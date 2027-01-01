import assert from "node:assert/strict";
import test from "node:test";
import {
  Account,
  Address,
  Contract,
  FeeBumpTransaction,
  Keypair,
  Networks,
  Operation,
  SorobanDataBuilder,
  StrKey,
  Transaction,
  TransactionBuilder,
  Asset,
  nativeToScVal,
  type xdr,
} from "@stellar/stellar-sdk";
import { SOURCE_CHAINS } from "@grantis-stellar/sdk/escrow";
import {
  STUDIO_CONTRACT_ID,
  TILLS,
  orderCode,
  paymentNonce,
  paymentToSign,
  prepareSignedPayment,
  type SignedPayment,
  type StudioOrder,
  type StudioPass,
} from "@grantis-stellar/sdk/studio";
import { decodeFunctionData, encodeFunctionData, parseAbi, type Hex } from "viem";
import type { Carrier } from "./carrier.js";
import { checkRefund, createGasStation, readPayment, readSponsorable, whyNot } from "./gasless.js";
import { OrderStore } from "./store.js";

const SERVER = Keypair.random();
const SERVER_ADDRESS = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const BUYER = "0x393cdf35ad383f30fafb4de530b796df6cf570db";
const maya = Keypair.random();

const address = (a: string) => Address.fromString(a).toScVal();
const buyArgs = (payer: string) => [
  address(payer),
  address(payer),
  nativeToScVal(7, { type: "u32" }),
  nativeToScVal(1, { type: "u32" }),
  nativeToScVal(false),
  nativeToScVal(1n, { type: "u64" }),
];
function signed(
  { contract = STUDIO_CONTRACT_ID, method = "buy", args = buyArgs(maya.publicKey()), tip = "100", rent = 2_999_600 as number | null, by = [maya] as Keypair[] } = {},
  op?: xdr.Operation,
) {
  const builder = new TransactionBuilder(new Account(maya.publicKey(), "41"), { fee: tip, networkPassphrase: Networks.TESTNET })
    .addOperation(op ?? new Contract(contract).call(method, ...args))
    .setTimeout(300);
  if (rent !== null) builder.setSorobanData(new SorobanDataBuilder().setResourceFee(rent).build());
  const tx = builder.build();
  by.forEach((k) => tx.sign(k));
  return tx.toXDR();
}

/** A Circle message the way our contract writes one: who sent it, where it goes, and how much. */
function burnMessage({ to = BUYER, units = 15_007_500n, domain = 1, sender = STUDIO_CONTRACT_ID } = {}): Hex {
  const word = (hex: string) => hex.padStart(64, "0");
  const number = (n: number) => n.toString(16).padStart(8, "0");
  const header = number(1) + number(27) + number(domain) + word("aa") + word("bb") + word("cc") + word("0") + number(2000) + number(2000);
  const from = Buffer.from(StrKey.decodeContract(sender)).toString("hex");
  return `0x${header}${number(1)}${word("dd")}${word(to.slice(2))}${word(units.toString(16))}${from}${word("0")}${word("0")}${word("0")}`;
}
const ORDER = {
  contract: STUDIO_CONTRACT_ID,
  id: 123_456,
  status: "refunded",
  paid: 150_075_000n,
  payer: { kind: "evm", address: BUYER, chainKey: "avalanche-fuji", chain: SOURCE_CHAINS["avalanche-fuji"] },
} as StudioOrder;

const carrier = (own: Partial<Carrier> = {}): Carrier => ({
  address: SERVER_ADDRESS,
  estimate: async () => 200_000n,
  send: async () => "0xfeed",
  check: async () => "landed",
  covers: async () => ["avalanche-fuji"],
  ...own,
});
const unexpected = () => assert.fail("not expected here");
const NOTHING = { getPass: unexpected, getTransfer: unexpected, open: unexpected };

test("only a buyer's own signed call to the studio contract is paid for", () => {
  const ok = readSponsorable(signed());
  assert.ok("tx" in ok && ok.method === "buy" && ok.cost === 3_000_000);

  const why = (xdr: string) => (readSponsorable(xdr) as { error?: string }).error;
  assert.equal(why("nonsense"), "not_a_transaction");
  assert.equal(why(signed({ contract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" })), "not_covered");
  assert.equal(why(signed({ method: "approve" })), "not_covered");
  assert.equal(why(signed({ method: "keep_contract" })), "not_covered");
  assert.equal(why(signed({}, Operation.payment({ destination: SERVER.publicKey(), asset: Asset.native(), amount: "1" }))), "not_covered");
  assert.equal(why(signed({ rent: 10_000_001 })), "too_expensive");
  assert.equal(why(signed({ tip: "5000000" })), "too_expensive");
  assert.equal(why(signed({ rent: null })), "not_prepared");
  assert.equal(why(signed({ by: [] })), "not_signed");
  assert.equal(why(signed({ by: [Keypair.random()] })), "not_signed");
  // The named payer is who gets a refund, so it can't be anyone but the wallet that signed.
  assert.equal(why(signed({ args: buyArgs(SERVER.publicKey()) })), "payer_is_not_the_signer");
  const wrapped = TransactionBuilder.buildFeeBumpTransaction(SERVER, "200", TransactionBuilder.fromXDR(signed(), Networks.TESTNET) as Transaction, Networks.TESTNET);
  assert.equal(why(wrapped.toXDR()), "already_sponsored");
});

test("the server pays the fee and the buyer stays the payer", async () => {
  const store = new OrderStore(":memory:");
  const sent: FeeBumpTransaction[] = [];
  let works = true;
  const gas = createGasStation({
    store,
    stellarSecret: SERVER.secret(),
    stellar: {
      simulateTransaction: async () => (works ? { result: {} } : { error: "no" }) as never,
      sendTransaction: async (tx: unknown) => (sent.push(tx as FeeBumpTransaction), { status: "PENDING", hash: "ab" }) as never,
    },
  });
  const mine = signed();
  assert.deepEqual(await gas.sponsor(mine), { status: 200, body: { status: "PENDING", hash: "ab" } });
  const [outer] = sent;
  const original = TransactionBuilder.fromXDR(mine, Networks.TESTNET);
  assert.equal(outer.feeSource, SERVER.publicKey());
  assert.equal(outer.innerTransaction.source, maya.publicKey());
  assert.deepEqual(outer.innerTransaction.hash(), original.hash(), "what the buyer signed is untouched");

  works = false;
  assert.deepEqual(await gas.sponsor(mine), { status: 422, error: "would_fail" });
  works = true;
  let last;
  for (let i = 0; i < 40; i++) last = await gas.sponsor(mine);
  assert.deepEqual(last, { status: 429, error: "daily_limit" });
  assert.ok(sent.length <= 30);
  store.close();

  const off = createGasStation({ store });
  assert.deepEqual(await off.sponsor(mine), { status: 503, error: "gasless_off" });
});

test("a refund only ever goes to the wallet that paid", () => {
  assert.deepEqual(checkRefund(ORDER, burnMessage()), { chain: "avalanche-fuji" });
  const why = (message: Hex, order = ORDER) => (checkRefund(order, message) as { error?: string }).error;
  assert.equal(why(burnMessage({ to: SERVER_ADDRESS })), "not_the_buyer", "not even to our own server");
  assert.equal(why(burnMessage({ to: `0x${"11".repeat(20)}` })), "not_the_buyer");
  assert.equal(why(burnMessage({ domain: 6 })), "wrong_chain");
  assert.equal(why(burnMessage({ units: 15_007_499n })), "wrong_amount");
  assert.equal(why(burnMessage({ sender: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" })), "not_our_refund");
  assert.equal(why("0x1234"), "not_a_refund");
  assert.equal(why(burnMessage(), { ...ORDER, status: "approved" }), "not_refunded");
  assert.equal(why(burnMessage(), { ...ORDER, payer: { ...ORDER.payer, kind: "stellar", chainKey: null } }), "refunded_on_stellar");
});

test("refunds are delivered once, and never when something doesn't match", async () => {
  const run = (message: Hex, order: StudioOrder | null = ORDER) => {
    const store = new OrderStore(":memory:");
    const deliveries: string[] = [];
    let state: "waiting" | "ready" | "delivered" = "waiting";
    const data = encodeFunctionData({ abi: parseAbi(["function receiveMessage(bytes message, bytes attestation) returns (bool)"]), args: [message, "0xabcd"] });
    const gas = createGasStation({
      store,
      carrier: carrier({ send: async (chain) => (deliveries.push(chain), "0xfeed") }),
      studio: {
        ...NOTHING,
        getOrder: async () => order,
        getTransactions: async () => ({ refund: "ff".repeat(32), visits: [] }),
        getRefund: async () => (state === "ready" ? { state, collect: { chainId: 1, to: "0x0", data } } : { state }) as never,
        listRefunds: async () => [ORDER.id],
      },
    });
    return { gas, deliveries, become: (next: typeof state) => (state = next) };
  };
  const code = orderCode(ORDER.id);

  const good = run(burnMessage());
  assert.equal(good.gas.wallets.evm?.toLowerCase(), SERVER_ADDRESS);
  assert.deepEqual(await good.gas.refund(code), { status: 200, body: { state: "waiting" } });
  good.become("ready");
  assert.deepEqual(await good.gas.refund(code), { status: 200, body: { state: "sent", txHash: "0xfeed" } });
  await good.gas.refund(code);
  await good.gas.sweep();
  assert.deepEqual(good.deliveries, ["avalanche-fuji"], "asked three times, sent once");
  good.become("delivered");
  assert.deepEqual(await good.gas.refund(code), { status: 200, body: { state: "delivered" } });

  const toUs = run(burnMessage({ to: SERVER_ADDRESS }));
  toUs.become("ready");
  assert.deepEqual(await toUs.gas.refund(code), { status: 422, error: "not_the_buyer" });
  assert.equal((await toUs.gas.sweep()).sent, 0);
  assert.deepEqual(toUs.deliveries, []);

  const missing = run(burnMessage(), null);
  assert.deepEqual(await missing.gas.refund(code), { status: 404, error: "order_not_found" });
  assert.deepEqual(await missing.gas.refund("../x"), { status: 400, error: "invalid_order" });
});

test("the gas money has a limit for each wallet and for everyone", () => {
  const store = new OrderStore(":memory:");
  const use = (who: string, cost: number) => store.takeGas({ who, kind: "stellar", cost, mostUses: 3, mostSpent: 100 });
  assert.deepEqual([use("a", 40), use("a", 40), use("a", 40), use("a", 20)], [true, true, false, true]);
  assert.equal(use("a", 0), false, "three uses is the most");
  assert.equal(use("b", 101), false);
  assert.equal(use("b", 100), true);
  store.close();
});

const PASS = {
  id: 237_620_547,
  version: 1,
  onSale: true,
  taken: 0,
  terms: { price: "10", places: 2, joinBy: 0, startsAt: 0, days: 30 },
} as StudioPass;
const SIGNATURE = `0x${"11".repeat(64)}1b`;
const payment = (own: Partial<SignedPayment> = {}): SignedPayment => ({
  ...prepareSignedPayment({ chain: "avalanche-fuji", buyer: BUYER, pass: PASS }),
  ...own,
});

function till(own: Partial<Carrier> = {}, pass: StudioPass | null = PASS) {
  const store = new OrderStore(":memory:");
  const sent: { chain: string; to: string; data: Hex }[] = [];
  const gas = createGasStation({
    store,
    stellarSecret: SERVER.secret(),
    studio: {
      getOrder: unexpected,
      getTransactions: unexpected,
      getRefund: unexpected,
      listRefunds: async () => [],
      getPass: async () => pass,
      getTransfer: async (_, hash) => (hash.endsWith("00") ? { state: "waiting" } : { state: "ready", message: "0x", attestation: "0x" }),
      open: async () => ({ orderId: ORDER.id, txHash: null }),
    },
    carrier: carrier({
      send: async (chain, call, _, record) => {
        const hash: Hex = `0x${String(sent.length + 1).repeat(64).slice(0, 64)}`;
        await record?.(hash);
        sent.push({ chain, ...call });
        return hash;
      },
      ...own,
    }),
  });
  return { gas, sent, store };
}

test("a signed payment is sent exactly as it was signed", async () => {
  const { gas, sent } = till();
  const p = payment();
  const answer = await gas.pay({ payment: p, signature: SIGNATURE });
  assert.deepEqual(answer, { status: 200, body: { state: "sent", txHash: `0x${"1".repeat(64)}` } });
  assert.equal(sent[0].to, TILLS["avalanche-fuji"]);
  const abi = parseAbi([
    "struct Payment { address buyer; uint256 amount; bytes32 studio; uint32 passId; uint32 terms; bytes32 holder; uint256 maxFee; uint32 finality; uint256 validBefore; bytes32 salt; }",
    "function pay(Payment p, bytes signature) returns (bytes32 nonce)",
  ]);
  const [asked, signature] = decodeFunctionData({ abi, data: sent[0].data }).args;
  assert.equal(asked.buyer.toLowerCase(), BUYER, "the buyer, who any refund goes to");
  assert.deepEqual([asked.amount, asked.maxFee, asked.passId, asked.terms, signature], [10_005_000n, 5_000n, PASS.id, 1, SIGNATURE]);
  // What the wallet shows its owner.
  const { message, domain } = paymentToSign(p);
  assert.deepEqual([message.from, message.to, message.value, domain.chainId], [p.buyer, TILLS["avalanche-fuji"], "10005000", 43113]);
  assert.equal(message.nonce, paymentNonce(p));
});

test("the same payment is never sent twice, however often it's asked for", async () => {
  const { gas, sent } = till();
  const p = payment();
  const answers = [];
  for (let i = 0; i < 3; i++) answers.push(await gas.pay({ payment: p, signature: SIGNATURE }));
  assert.equal(sent.length, 1);
  assert.deepEqual(answers[2], answers[0]);

  // Changing anything makes it a different payment, which the buyer hasn't signed.
  for (const change of [{ passId: 1 }, { terms: 2 }, { maxFee: "1" }, { finality: 2000 }, { holder: maya.publicKey() }, { studio: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" }, { salt: `0x${"22".repeat(32)}` as Hex }]) {
    assert.notEqual(paymentNonce({ ...p, ...change }), paymentNonce(p), JSON.stringify(change));
  }
});

test("it only says nothing was sent when that's certain", async () => {
  const before = till({ send: async () => Promise.reject(new Error("no connection")) });
  assert.deepEqual(await before.gas.pay({ payment: payment(), signature: SIGNATURE }), { status: 503, error: "could_not_send", sent: false });

  // On record, then the connection dropped. It may have gone.
  const p = payment();
  let known: "missing" | "landed" = "missing";
  let works = true;
  const during = till({
    send: async (_, __, ___, record) => (await record?.("0xabc"), Promise.reject(new Error("timeout"))),
    check: async () => known,
    estimate: async () => (works ? 1n : Promise.reject(new Error("authorization is used"))),
  });
  assert.deepEqual(await during.gas.pay({ payment: p, signature: SIGNATURE }), { status: 503, error: "could_not_tell" });
  works = false;
  assert.deepEqual(await during.gas.pay({ payment: p, signature: SIGNATURE }), { status: 503, error: "could_not_tell" });
  known = "landed";
  assert.deepEqual(await during.gas.pay({ payment: p, signature: SIGNATURE }), { status: 200, body: { state: "sent", txHash: "0xabc" } });

  // It never arrived, and its signature has run out. It can't arrive now.
  const old = payment({ validBefore: Math.floor(Date.now() / 1000) - 120 });
  const late = till({ check: async () => "missing" });
  late.store.saveTravel({ chain: old.chain, nonce: paymentNonce(old), txHash: "0xdef" });
  assert.deepEqual(await late.gas.pay({ payment: old, signature: SIGNATURE }), { status: 422, error: "expired", sent: false });
});

test("no gas is spent on a payment that would only bounce", async () => {
  const why = async (p: SignedPayment, pass: StudioPass | null = PASS, own: Partial<Carrier> = {}) => {
    const t = till(own, pass);
    const answer = await t.gas.pay({ payment: p, signature: SIGNATURE });
    assert.equal(t.sent.length, 0);
    assert.ok(answer.status !== 200 && answer.sent === false);
    return answer.error;
  };
  assert.equal(await why(payment(), null), "no_such_pass");
  assert.equal(await why(payment(), { ...PASS, onSale: false }), "not_on_sale");
  assert.equal(await why(payment(), { ...PASS, version: 2 }), "pass_changed");
  assert.equal(await why(payment(), { ...PASS, taken: 2 }), "sold_out");
  assert.equal(await why(payment({ amount: "9005000" })), "wrong_amount");
  assert.equal(await why(payment({ maxFee: "5000000" })), "wrong_amount");
  assert.equal(await why(payment({ validBefore: 1_000 })), "expired");
  assert.equal(await why(payment({ studio: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" })), "another_contract");
  assert.equal(await why(payment(), PASS, { estimate: async () => Promise.reject(new Error("invalid signature")) }), "would_fail");
  assert.equal(whyNot(payment(), { ...PASS, terms: { ...PASS.terms, joinBy: 5 } }, 6), "closed");
  for (const junk of [null, {}, { ...payment(), chain: "toString" }, { ...payment(), buyer: "0x1" }, { ...payment(), passId: -1 }, { ...payment(), holder: "x" }, { ...payment(), amount: "1e9" }]) {
    assert.equal(readPayment(junk), null);
  }
  const t = till();
  assert.deepEqual(await t.gas.pay({ payment: payment(), signature: "0x12" }), { status: 400, error: "not_a_payment", sent: false });
  let last;
  for (let i = 0; i < 12; i++) last = await t.gas.pay({ payment: payment(), signature: SIGNATURE });
  assert.deepEqual(last, { status: 429, error: "daily_limit", sent: false });
  assert.equal(t.sent.length, 10);
});

test("a payment becomes an order even if its buyer closes the page", async () => {
  const { gas, store } = till();
  assert.deepEqual(await gas.open({ chain: "avalanche-fuji", txHash: `0x${"0".repeat(64)}` }), { status: 200, body: { state: "waiting" } });
  assert.deepEqual(await gas.open({ chain: "nope", txHash: "0x1" }), { status: 400, error: "not_a_payment" });
  await gas.pay({ payment: payment(), signature: SIGNATURE });
  assert.equal(store.listTravels().length, 1);
  assert.equal((await gas.sweep()).opened, 1);
  assert.equal(store.listTravels().length, 0);
  assert.deepEqual(await gas.open({ chain: "avalanche-fuji", txHash: `0x${"1".repeat(64)}` }), { status: 200, body: { state: "opened", order: orderCode(ORDER.id) } });
  store.close();
});
