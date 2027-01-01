import {
  FeeBumpTransaction,
  Keypair,
  Networks,
  StrKey,
  Transaction,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import {
  CCTP_MESSAGE_TRANSMITTER,
  EscrowContractError,
  SOURCE_CHAINS,
  burnAmounts,
  keypairSigner,
  readBurn,
  type SourceChain,
  type SponsoredSend,
} from "@grantis-stellar/sdk/escrow";
import {
  SPONSORED_METHODS,
  PREVIOUS_STUDIO_CONTRACT_ID,
  STUDIO_CONTRACT_ID,
  createStudioClient,
  orderCode,
  orderNumber,
  paymentNonce,
  sendSignedPayment,
  type OpenedOrder,
  type RefundDrop,
  type SignedPayment,
  type StudioClient,
  type StudioOrder,
  type StudioPass,
} from "@grantis-stellar/sdk/studio";
import { decodeFunctionData, type Hex } from "viem";
import { createCarrier, type Carrier } from "./carrier.js";
import type { GasUse, Travel } from "./store.js";

/**
 * Pays gas so buyers don't have to. It never holds or receives a buyer's USDC:
 *
 * - On Stellar, the buyer signs their own payment and this only wraps it to pay the fee. The buyer
 *   stays the payer on record, which is where any refund goes.
 * - From other chains, it sends a payment the buyer signed. The signature covers the pass, who holds
 *   it, the studio and the fee, and the contract it goes through names the buyer as the payer.
 * - On other chains, it delivers a refund that our contract already addressed and Circle signed. It
 *   checks the address is the wallet that paid, and couldn't change it if it wanted to.
 */

/** More than any covered call costs. Most of what's declared comes back unspent. */
const MOST_PER_CALL = 10_000_000; // 1 XLM, in stroops
/** Per operation, in stroops. Twice the network minimum. */
const TIP = 200;
const MOST_PER_WALLET = { uses: 30, spent: 60_000_000 };
const MOST_ON_STELLAR = { uses: 2_000, spent: 2_000_000_000 }; // 200 XLM a day for everyone
const TRIES_PER_REFUND = 5;
const REFUNDS_PER_DAY = 300;
const PAYMENTS_PER_WALLET = 10;
const PAYMENTS_PER_DAY = 300;
/** How long to trust a delivery that hasn't been mined yet. */
const IN_FLIGHT_MS = 60_000;
/** Scheduled sweeps look back this far, so one missed run doesn't matter. */
const SWEEP_SECONDS = 2 * 60 * 60;

export interface GasStore {
  takeGas(use: GasUse): boolean | Promise<boolean>;
  /** Drops records that are more than 30 days old. */
  forgetGas(): void | Promise<void>;
  getTravel(chain: string, nonce: string): string | null | Promise<string | null>;
  saveTravel(travel: Travel): void | Promise<void>;
  listTravels(): Travel[] | Promise<Travel[]>;
  endTravel(chain: string, txHash: string, order: string): void | Promise<void>;
}

export type Answer<T> = { status: 200; body: T } | { status: 400 | 404 | 422 | 429 | 503; error: string };
/** `sent: false` is a promise that the payment didn't leave the buyer's wallet. */
export type PayAnswer =
  | { status: 200; body: { state: "sent"; txHash: string } }
  | { status: 400 | 422 | 429 | 503; error: string; sent?: false };
const no = (status: 400 | 404 | 422 | 429 | 503, error: string) => ({ status, error }) as const;

/** What a signed transaction asks for, if it's one we cover. Says why not otherwise. */
export function readSponsorable(signedXdr: string): { tx: Transaction; method: string; cost: number } | { error: string } {
  let tx: Transaction | FeeBumpTransaction;
  try {
    tx = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);
  } catch {
    return { error: "not_a_transaction" };
  }
  if (tx instanceof FeeBumpTransaction) return { error: "already_sponsored" };
  const [op, ...others] = tx.operations;
  if (others.length || op?.type !== "invokeHostFunction") return { error: "not_covered" };
  if (op.source && op.source !== tx.source) return { error: "not_covered" };
  if (op.func.switch().name !== "hostFunctionTypeInvokeContract") return { error: "not_covered" };
  const call = op.func.invokeContract();
  const contract = call.contractAddress();
  if (
    contract.switch().name !== "scAddressTypeContract" ||
    StrKey.encodeContract(Buffer.from(contract.contractId() as unknown as Uint8Array)) !== STUDIO_CONTRACT_ID
  ) {
    return { error: "not_covered" };
  }
  const method = call.functionName().toString();
  if (!SPONSORED_METHODS.has(method)) return { error: "not_covered" };
  // The contract refunds whoever is named as the payer, so that has to be the wallet that signed.
  if (method === "buy" && scValToNative(call.args()[0]) !== tx.source) return { error: "payer_is_not_the_signer" };
  const resources = tx.toEnvelope().v1().tx().ext().value()?.resourceFee();
  if (!resources) return { error: "not_prepared" };
  // Most of a fee is for storage and comes back if unused. The rest is a tip, and we pay the minimum.
  const tip = BigInt(tx.fee) - resources.toBigInt();
  const cost = Number(resources.toBigInt()) + 2 * TIP;
  if (tip > TIP || cost > MOST_PER_CALL) return { error: "too_expensive" };
  // Otherwise anyone could use up someone else's share by sending transactions in their name.
  const owner = Keypair.fromPublicKey(tx.source);
  if (!tx.signatures.some((s) => owner.verify(tx.hash(), s.signature()))) return { error: "not_signed" };
  return { tx, method, cost };
}

/** Where a refund may go: the wallet that paid, on the chain it paid from. Nothing else is delivered. */
export function checkRefund(order: StudioOrder, message: Hex): { chain: SourceChain } | { error: string } {
  const chain = order.payer.chainKey;
  if (order.status !== "refunded") return { error: "not_refunded" };
  if (order.payer.kind !== "evm" || !chain) return { error: "refunded_on_stellar" };
  const burn = readBurn(message);
  if (!burn) return { error: "not_a_refund" };
  if (burn.sender !== Buffer.from(StrKey.decodeContract(order.contract)).toString("hex")) return { error: "not_our_refund" };
  if (burn.toDomain !== SOURCE_CHAINS[chain].domain) return { error: "wrong_chain" };
  if (burn.recipient !== order.payer.address.toLowerCase()) return { error: "not_the_buyer" };
  // Stellar counts USDC in seven decimals, other chains in six.
  if (burn.units !== order.paid / 10n) return { error: "wrong_amount" };
  return { chain };
}

const isChain = (value: unknown): value is SourceChain => typeof value === "string" && Object.hasOwn(SOURCE_CHAINS, value);

/** A payment someone posted, if it has the right shape. Says nothing about whether it's any good. */
export function readPayment(input: unknown): SignedPayment | null {
  if (!input || typeof input !== "object") return null;
  const p = input as Record<string, unknown>;
  const whole = (v: unknown, most: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
  const units = (v: unknown) => typeof v === "string" && /^[0-9]{1,18}$/.test(v);
  const u32 = 0xffffffff;
  if (
    !isChain(p.chain) ||
    typeof p.buyer !== "string" || !/^0x[0-9a-f]{40}$/i.test(p.buyer) ||
    !units(p.amount) || !units(p.maxFee) || !whole(p.finality, u32) ||
    typeof p.studio !== "string" || !StrKey.isValidContract(p.studio) ||
    !whole(p.passId, u32) || !whole(p.terms, u32) || !whole(p.validBefore, 1e11) ||
    !(p.holder === null || (typeof p.holder === "string" && StrKey.isValidEd25519PublicKey(p.holder))) ||
    typeof p.salt !== "string" || !/^0x[0-9a-f]{64}$/i.test(p.salt)
  ) {
    return null;
  }
  const { chain, buyer, amount, maxFee, finality, studio, passId, terms, holder, validBefore, salt } = p as unknown as SignedPayment;
  return { chain, buyer, amount, maxFee, finality, studio, passId, terms, holder, validBefore, salt };
}

/** Why a payment would only bounce. Sending it would waste gas twice and the buyer's time. */
export function whyNot(p: SignedPayment, pass: StudioPass | null, now: number): string | null {
  if (!pass) return "no_such_pass";
  const { price, places, joinBy, startsAt, days } = pass.terms;
  if (pass.version !== p.terms) return "pass_changed";
  if (!pass.onSale) return "not_on_sale";
  if (places > 0 && pass.taken >= places) return "sold_out";
  if ((joinBy > 0 && now > joinBy) || (startsAt > 0 && now > startsAt + days * 86_400)) return "closed";
  if (Number(price) <= 0) return "free";
  const right = (["fast", "standard"] as const).some((speed) => {
    const { total, fee, finality } = burnAmounts(price, speed);
    return p.amount === String(total) && p.maxFee === String(fee) && p.finality === finality;
  });
  return right ? null : "wrong_amount";
}

const RECEIVE = [
  {
    type: "function",
    name: "receiveMessage",
    stateMutability: "nonpayable",
    inputs: [
      { name: "message", type: "bytes" },
      { name: "attestation", type: "bytes" },
    ],
    outputs: [{ type: "bool" }],
  },
] as const;

export interface GasStationOptions {
  store: GasStore;
  stellarSecret?: string;
  evmKey?: string;
  /** For tests. */
  studio?: Pick<StudioClient, "getOrder" | "getPass" | "getTransactions" | "getTransfer" | "getRefund" | "listRefunds" | "open">;
  carrier?: Carrier;
  stellar?: Pick<rpc.Server, "simulateTransaction" | "sendTransaction">;
}

export function createGasStation(options: GasStationOptions) {
  const { store } = options;
  const payer = options.stellarSecret ? Keypair.fromSecret(options.stellarSecret) : null;
  const carrier = options.carrier ?? (options.evmKey ? createCarrier(options.evmKey) : null);
  const studio =
    options.studio ??
    createStudioClient(options.stellarSecret ? { signer: keypairSigner(options.stellarSecret) } : {});
  /** This contract, then the one before it, whose refunds are still owed. */
  const books = options.studio ? [studio] : [studio, createStudioClient({ contractId: PREVIOUS_STUDIO_CONTRACT_ID })];
  const stellar = options.stellar ?? new rpc.Server("https://soroban-testnet.stellar.org");
  const inFlight = new Map<number, { txHash: string; at: number }>();

  async function sponsor(signedXdr: unknown): Promise<Answer<SponsoredSend>> {
    if (!payer) return no(503, "gasless_off");
    if (typeof signedXdr !== "string" || signedXdr.length > 20_000) return no(400, "not_a_transaction");
    const asked = readSponsorable(signedXdr);
    if ("error" in asked) return no(asked.error === "not_a_transaction" ? 400 : 422, asked.error);
    const { tx, cost } = asked;
    // A transaction that fails still costs its fee, so check it would work.
    const tried = await stellar.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(tried)) return no(422, "would_fail");
    const allowed =
      (await store.takeGas({ who: tx.source, kind: "stellar", cost, mostUses: MOST_PER_WALLET.uses, mostSpent: MOST_PER_WALLET.spent })) &&
      (await store.takeGas({ who: "all", kind: "stellar", cost, mostUses: MOST_ON_STELLAR.uses, mostSpent: MOST_ON_STELLAR.spent }));
    if (!allowed) return no(429, "daily_limit");

    const wrapped = TransactionBuilder.buildFeeBumpTransaction(payer, String(TIP), tx, Networks.TESTNET);
    wrapped.sign(payer);
    const sent = await stellar.sendTransaction(wrapped);
    if (sent.status !== "ERROR") return { status: 200, body: { status: sent.status, hash: sent.hash } };
    const result = sent.errorResult?.result();
    const why = result?.switch().name ?? "unknown";
    // The inner transaction's own reason is the one its owner can act on.
    const inner = why === "txFeeBumpInnerFailed" ? result?.innerResultPair().result().result().switch().name : why;
    // Anything wrong on our side, such as an empty gas wallet, is a reason for the buyer to pay instead.
    return inner === "txBadSeq" ? { status: 200, body: { status: "ERROR", why: inner } } : no(503, "could_not_send");
  }

  async function refund(code: unknown): Promise<Answer<RefundDrop>> {
    if (!carrier) return no(503, "gasless_off");
    const id = typeof code === "string" ? orderNumber(code) : null;
    if (!id) return no(400, "invalid_order");
    for (const on of books) {
      const order = await on.getOrder(id);
      if (order) return refundOrder(order, on);
    }
    return no(404, "order_not_found");
  }

  async function refundOrder(order: StudioOrder, on: Pick<StudioClient, "getTransactions" | "getRefund">): Promise<Answer<RefundDrop>> {
    const chain = order.payer.chainKey;
    if (order.status !== "refunded") return no(422, "not_refunded");
    if (order.payer.kind !== "evm" || !chain) return no(422, "refunded_on_stellar");
    const going = inFlight.get(order.id);
    const fresh = going && Date.now() - going.at < IN_FLIGHT_MS ? going : null;

    const { refund: txHash } = await on.getTransactions(order);
    if (!txHash) return no(404, "refund_not_found");
    const now = await on.getRefund(chain, txHash);
    if (now.state !== "ready") return { status: 200, body: { state: now.state } };
    if (fresh) return { status: 200, body: { state: "sent", txHash: fresh.txHash } };

    const [message] = decodeFunctionData({ abi: RECEIVE, data: now.collect.data }).args;
    const checked = checkRefund(order, message);
    if ("error" in checked) return no(422, checked.error);
    const allowed =
      (await store.takeGas({ who: String(order.id), kind: "refund", cost: 1, mostUses: TRIES_PER_REFUND, mostSpent: TRIES_PER_REFUND })) &&
      (await store.takeGas({ who: "all", kind: "refund", cost: 1, mostUses: REFUNDS_PER_DAY, mostSpent: REFUNDS_PER_DAY }));
    if (!allowed) return no(429, "daily_limit");
    if (!carrier) return no(503, "gasless_off");
    try {
      const call = { to: CCTP_MESSAGE_TRANSMITTER as Hex, data: now.collect.data };
      // Estimating runs it first, so a delivery that would fail costs nothing.
      const sent = await carrier.send(checked.chain, call, await carrier.estimate(checked.chain, call));
      inFlight.set(order.id, { txHash: sent, at: Date.now() });
      return { status: 200, body: { state: "sent", txHash: sent } };
    } catch {
      // Someone may have delivered it just now. If not, our gas wallet couldn't, and the buyer can.
      const after = await on.getRefund(chain, txHash).catch(() => null);
      return after?.state === "delivered" ? { status: 200, body: { state: "delivered" } } : no(503, "could_not_send");
    }
  }

  /**
   * Sends a payment its buyer has signed, and pays the gas. The signature covers all of it, so this
   * can send it or not, and nothing else. `sent: false` promises that it didn't.
   */
  async function pay(input: { payment?: unknown; signature?: unknown }): Promise<PayAnswer> {
    let unsure = false;
    const refused = (status: 400 | 422 | 429 | 503, error: string): PayAnswer =>
      unsure ? { status: 503, error: "could_not_tell" } : { status, error, sent: false };
    if (!carrier || !payer) return refused(503, "gasless_off");
    const p = readPayment(input.payment);
    const signature = input.signature;
    if (!p || typeof signature !== "string" || !/^0x([0-9a-f]{2}){65,2000}$/i.test(signature)) return refused(400, "not_a_payment");
    const nonce = paymentNonce(p);

    // Asked again about one we've sent: the same answer, not a second payment.
    const before = await store.getTravel(p.chain, nonce);
    if (before) {
      const became = await carrier.check(p.chain, before);
      if (became === "landed" || became === "pending") return { status: 200, body: { state: "sent", txHash: before } };
      // It may just not have been noticed yet, so nobody can promise it didn't go. Once the signature
      // has run out it never can, and that's an answer.
      unsure = became === "missing" && Date.now() / 1000 < p.validBefore + 60;
    }

    if (p.studio !== STUDIO_CONTRACT_ID) return refused(422, "another_contract");
    const now = Date.now() / 1000;
    if (p.validBefore < now + 20 || p.validBefore > now + 3_600) return refused(422, "expired");
    const pass = await studio.getPass(p.passId);
    const wrong = whyNot(p, pass, now);
    if (wrong) return refused(422, wrong);

    const call = sendSignedPayment(p, signature as Hex);
    let gas: bigint;
    try {
      // Runs the whole payment first. A bad signature or an empty wallet stops here, for free.
      gas = await carrier.estimate(p.chain, call);
    } catch {
      return refused(422, "would_fail");
    }
    const allowed =
      (await store.takeGas({ who: p.buyer.toLowerCase(), kind: "pay", cost: 1, mostUses: PAYMENTS_PER_WALLET, mostSpent: PAYMENTS_PER_WALLET })) &&
      (await store.takeGas({ who: "all", kind: "pay", cost: 1, mostUses: PAYMENTS_PER_DAY, mostSpent: PAYMENTS_PER_DAY }));
    if (!allowed) return refused(429, "daily_limit");

    let recorded = false;
    try {
      const txHash = await carrier.send(p.chain, call, gas, async (hash) => {
        await store.saveTravel({ chain: p.chain, nonce, txHash: hash });
        recorded = true;
      });
      return { status: 200, body: { state: "sent", txHash } };
    } catch {
      // Before it's on record, nothing was sent. After, it may have been, so don't claim either way.
      return recorded ? { status: 503, error: "could_not_tell" } : refused(503, "could_not_send");
    }
  }

  /** Brings a payment that has left its chain into its order on Stellar. */
  async function open(input: { chain?: unknown; txHash?: unknown }): Promise<Answer<OpenedOrder>> {
    if (!payer) return no(503, "gasless_off");
    const { chain, txHash } = input;
    if (!isChain(chain) || typeof txHash !== "string" || !/^0x[0-9a-f]{64}$/i.test(txHash)) return no(400, "not_a_payment");
    const transfer = await studio.getTransfer(chain, txHash);
    if (transfer.state !== "ready") return { status: 200, body: { state: "waiting" } };
    const allowed =
      (await store.takeGas({ who: txHash.toLowerCase(), kind: "open", cost: 1, mostUses: TRIES_PER_REFUND, mostSpent: TRIES_PER_REFUND })) &&
      (await store.takeGas({ who: "all", kind: "open", cost: 1, mostUses: PAYMENTS_PER_DAY, mostSpent: PAYMENTS_PER_DAY }));
    if (!allowed) return no(429, "daily_limit");
    try {
      // The contract turns away anything that isn't a payment to it, before any fee is spent.
      const { orderId } = await studio.open(chain, transfer);
      const order = orderCode(orderId);
      await store.endTravel(chain, txHash, order);
      return { status: 200, body: { state: "opened", order } };
    } catch (error) {
      return error instanceof EscrowContractError ? no(422, "not_a_payment_to_us") : no(503, "could_not_open");
    }
  }

  /** Delivers anything recent that nobody asked about, for buyers who closed the page. */
  async function sweep(since = Math.floor(Date.now() / 1000) - SWEEP_SECONDS) {
    if (!carrier) return { found: 0, sent: 0 };
    await store.forgetGas();
    let found = 0;
    let sent = 0;
    for (const on of books) {
      for (const id of await on.listRefunds(since)) {
        found++;
        const order = await on.getOrder(id).catch(() => null);
        if (order?.payer.kind !== "evm" || order.status !== "refunded") continue;
        const answer = await refundOrder(order, on).catch(() => null);
        if (answer?.status === 200 && answer.body.state === "sent") sent++;
      }
    }
    // Payments whose buyer closed the page before they arrived on Stellar.
    let opened = 0;
    for (const t of await store.listTravels()) {
      const answer = await open({ chain: t.chain, txHash: t.txHash }).catch(() => null);
      if (answer?.status === 200 && answer.body.state === "opened") opened++;
    }
    return { found, sent, opened };
  }

  return {
    sponsor,
    refund,
    pay,
    open,
    sweep,
    wallets: { stellar: payer?.publicKey() ?? null, evm: carrier?.address ?? null },
    /** Chains where a buyer can pay without gas right now. Both halves need money for it. */
    payments: async () => (carrier && payer ? carrier.covers() : []),
  };
}

export type GasStation = ReturnType<typeof createGasStation>;
