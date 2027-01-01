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
  SOURCE_CHAINS,
  readBurn,
  type SourceChain,
  type SponsoredSend,
} from "@grantis-stellar/sdk/escrow";
import {
  SPONSORED_METHODS,
  STUDIO_CONTRACT_ID,
  createStudioClient,
  orderNumber,
  type RefundDrop,
  type StudioClient,
  type StudioOrder,
} from "@grantis-stellar/sdk/studio";
import { createPublicClient, createWalletClient, decodeFunctionData, defineChain, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { GasUse } from "./store.js";

/**
 * Pays gas so buyers don't have to. It never holds or receives a buyer's USDC:
 *
 * - On Stellar, the buyer signs their own payment and this only wraps it to pay the fee. The buyer
 *   stays the payer on record, which is where any refund goes.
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
/** How long to trust a delivery that hasn't been mined yet. */
const IN_FLIGHT_MS = 60_000;
/** Scheduled sweeps look back this far, so one missed run doesn't matter. */
const SWEEP_SECONDS = 2 * 60 * 60;

export interface GasStore {
  takeGas(use: GasUse): boolean | Promise<boolean>;
  /** Drops records that are more than 30 days old. */
  forgetGas(): void | Promise<void>;
}

export type Answer<T> = { status: 200; body: T } | { status: 400 | 404 | 422 | 429 | 503; error: string };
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
  if (burn.sender !== Buffer.from(StrKey.decodeContract(STUDIO_CONTRACT_ID)).toString("hex")) return { error: "not_our_refund" };
  if (burn.toDomain !== SOURCE_CHAINS[chain].domain) return { error: "wrong_chain" };
  if (burn.recipient !== order.payer.address.toLowerCase()) return { error: "not_the_buyer" };
  // Stellar counts USDC in seven decimals, other chains in six.
  if (burn.units !== order.paid / 10n) return { error: "wrong_amount" };
  return { chain };
}

const chainOf = (key: SourceChain) => {
  const { chainId, name, rpcUrl } = SOURCE_CHAINS[key];
  return defineChain({
    id: chainId,
    name,
    nativeCurrency: { name: "Gas", symbol: "GAS", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
};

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
  studio?: Pick<StudioClient, "getOrder" | "getTransactions" | "getRefund" | "listRefunds">;
  send?: (chain: SourceChain, message: Hex, attestation: Hex) => Promise<Hex>;
  stellar?: Pick<rpc.Server, "simulateTransaction" | "sendTransaction">;
}

export function createGasStation(options: GasStationOptions) {
  const { store } = options;
  const payer = options.stellarSecret ? Keypair.fromSecret(options.stellarSecret) : null;
  const account = options.evmKey ? privateKeyToAccount(options.evmKey as Hex) : null;
  const studio = options.studio ?? createStudioClient();
  const stellar = options.stellar ?? new rpc.Server("https://soroban-testnet.stellar.org");
  const inFlight = new Map<number, { txHash: string; at: number }>();
  const turns = new Map<SourceChain, Promise<unknown>>();

  /** One at a time on each chain, because a wallet's transactions are numbered. */
  const deliver =
    options.send ??
    (async (key: SourceChain, message: Hex, attestation: Hex) => {
      if (!account) throw new Error("No gas wallet.");
      const chain = chainOf(key);
      const reader = createPublicClient({ chain, transport: http() });
      const call = { address: CCTP_MESSAGE_TRANSMITTER, abi: RECEIVE, functionName: "receiveMessage", args: [message, attestation] } as const;
      const work = (turns.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
        // Estimating runs it first, so a delivery that would fail costs nothing.
        const gas = await reader.estimateContractGas({ ...call, account });
        return createWalletClient({ account, chain, transport: http() }).writeContract({ ...call, gas: (gas * 13n) / 10n });
      });
      turns.set(key, work);
      return work;
    });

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
    if (!account && !options.send) return no(503, "gasless_off");
    const id = typeof code === "string" ? orderNumber(code) : null;
    if (!id) return no(400, "invalid_order");
    const order = await studio.getOrder(id);
    if (!order) return no(404, "order_not_found");
    return refundOrder(order);
  }

  async function refundOrder(order: StudioOrder): Promise<Answer<RefundDrop>> {
    const chain = order.payer.chainKey;
    if (order.status !== "refunded") return no(422, "not_refunded");
    if (order.payer.kind !== "evm" || !chain) return no(422, "refunded_on_stellar");
    const going = inFlight.get(order.id);
    const fresh = going && Date.now() - going.at < IN_FLIGHT_MS ? going : null;

    const { refund: txHash } = await studio.getTransactions(order);
    if (!txHash) return no(404, "refund_not_found");
    const now = await studio.getRefund(chain, txHash);
    if (now.state !== "ready") return { status: 200, body: { state: now.state } };
    if (fresh) return { status: 200, body: { state: "sent", txHash: fresh.txHash } };

    const [message, attestation] = decodeFunctionData({ abi: RECEIVE, data: now.collect.data }).args;
    const checked = checkRefund(order, message);
    if ("error" in checked) return no(422, checked.error);
    const allowed =
      (await store.takeGas({ who: String(order.id), kind: "refund", cost: 1, mostUses: TRIES_PER_REFUND, mostSpent: TRIES_PER_REFUND })) &&
      (await store.takeGas({ who: "all", kind: "refund", cost: 1, mostUses: REFUNDS_PER_DAY, mostSpent: REFUNDS_PER_DAY }));
    if (!allowed) return no(429, "daily_limit");
    try {
      const sent = await deliver(checked.chain, message, attestation);
      inFlight.set(order.id, { txHash: sent, at: Date.now() });
      return { status: 200, body: { state: "sent", txHash: sent } };
    } catch {
      // Someone may have delivered it just now. If not, our gas wallet couldn't, and the buyer can.
      const after = await studio.getRefund(chain, txHash).catch(() => null);
      return after?.state === "delivered" ? { status: 200, body: { state: "delivered" } } : no(503, "could_not_send");
    }
  }

  /** Delivers anything recent that nobody asked about, for buyers who closed the page. */
  async function sweep(since = Math.floor(Date.now() / 1000) - SWEEP_SECONDS) {
    if (!account && !options.send) return { found: 0, sent: 0 };
    await store.forgetGas();
    const ids = await studio.listRefunds(since);
    let sent = 0;
    for (const id of ids) {
      const order = await studio.getOrder(id).catch(() => null);
      if (order?.payer.kind !== "evm" || order.status !== "refunded") continue;
      const answer = await refundOrder(order).catch(() => null);
      if (answer?.status === 200 && answer.body.state === "sent") sent++;
    }
    return { found: ids.length, sent };
  }

  return {
    sponsor,
    refund,
    sweep,
    wallets: { stellar: payer?.publicKey() ?? null, evm: account?.address ?? null },
  };
}

export type GasStation = ReturnType<typeof createGasStation>;
