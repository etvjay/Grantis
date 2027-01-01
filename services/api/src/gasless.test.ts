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
import { STUDIO_CONTRACT_ID, orderCode, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { encodeFunctionData, parseAbi, type Hex } from "viem";
import { checkRefund, createGasStation, readSponsorable } from "./gasless.js";
import { OrderStore } from "./store.js";

const SERVER = Keypair.random();
const SERVER_EVM = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"; // a well-known test key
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
  id: 123_456,
  status: "refunded",
  paid: 150_075_000n,
  payer: { kind: "evm", address: BUYER, chainKey: "avalanche-fuji", chain: SOURCE_CHAINS["avalanche-fuji"] },
} as StudioOrder;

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
      evmKey: SERVER_EVM,
      studio: {
        getOrder: async () => order,
        getTransactions: async () => ({ refund: "ff".repeat(32), visits: [] }),
        getRefund: async () => (state === "ready" ? { state, collect: { chainId: 1, to: "0x0", data } } : { state }) as never,
        listRefunds: async () => [ORDER.id],
      },
      send: async (chain) => (deliveries.push(chain), "0xfeed"),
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
