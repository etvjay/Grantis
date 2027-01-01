import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { inTurn, isBusy } from "../escrow/soroban.js";
import { readBurn } from "../escrow/circle.js";
import { deliverRefund, grantisPaysFees } from "./gasless.js";
import {
  STUDIO_CONTRACT_ID,
  createEntryKey,
  createStudioClient,
  encodePassRequest,
  entryKeyOf,
  linkMessage,
  makeEntryCode,
  orderCode,
  orderNumber,
  priceFor,
  readEntryCode,
  usdcText,
  verifyEntryCode,
  type StudioPass,
} from "./index.js";

const PERSON = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const pass = (price: string, each?: bigint) =>
  ({ id: 7, version: 3, terms: { price }, sponsorship: each ? { each } : null }) as unknown as StudioPass;

test("an order's number and its code are the same thing", () => {
  for (const n of [1, 31, 32, 495_232_957_037, 2 ** 40 - 1]) assert.equal(orderNumber(orderCode(n)), n);
  assert.equal(orderCode(2 ** 40 - 1), "ZZZZZZZZ");
  // People type codes by hand.
  assert.equal(orderNumber("00oo-ooil"), orderNumber("00000011"));
  for (const bad of ["", "ABC", "ABCDEFGHJ", "ABCDEFGU", "00000000"]) assert.equal(orderNumber(bad), null, bad);
});

test("an entry code works for its order, contract and device only", () => {
  const key = createEntryKey();
  assert.equal(entryKeyOf(key.secret), key.publicKey);
  const text = makeEntryCode(key.secret, STUDIO_CONTRACT_ID, 495_232_957_037, 1_800_000_000);
  // It may sit at the end of a link, so a phone's own camera can open it.
  const code = readEntryCode(`https://usegrantis.vercel.app/e#${text}`);
  assert.ok(code);
  assert.deepEqual([code.orderId, code.time], [495_232_957_037, 1_800_000_000]);
  assert.ok(verifyEntryCode(code, STUDIO_CONTRACT_ID, key.publicKey));
  assert.ok(!verifyEntryCode({ ...code, orderId: 1 }, STUDIO_CONTRACT_ID, key.publicKey));
  assert.ok(!verifyEntryCode({ ...code, time: code.time + 1 }, STUDIO_CONTRACT_ID, key.publicKey));
  assert.ok(!verifyEntryCode(code, StrKey.encodeContract(new Uint8Array(32) as unknown as Buffer), key.publicKey));
  assert.ok(!verifyEntryCode(code, STUDIO_CONTRACT_ID, createEntryKey().publicKey));
  assert.ok(!verifyEntryCode(code, STUDIO_CONTRACT_ID, "nonsense"));
  for (const bad of ["", "hello", "G1.1.1.x", text.slice(0, -4)]) assert.equal(readEntryCode(bad), null);
});

test("a payment from another chain says what it's for, the way the contract reads it", () => {
  // Version 2, pass 7, terms 3, then who gets the pass.
  assert.equal(encodePassRequest(7, 3), `0x02${"00000007"}${"00000003"}00${"0".repeat(64)}`);
  const id = Buffer.from(StrKey.decodeEd25519PublicKey(PERSON)).toString("hex");
  assert.equal(encodePassRequest(7, 3, PERSON), `0x020000000700000003${"01"}${id}`);
  assert.equal((encodePassRequest(7, 3).length - 2) / 2, 42);
  assert.throws(() => encodePassRequest(7, 3, STUDIO_CONTRACT_ID));

  const { total, approve, pay } = createStudioClient().preparePayment({ chain: "base-sepolia", pass: pass("10") });
  assert.equal(total, 10_005_000n); // Ten dollars and the most the fast lane can cost.
  assert.equal(approve.chainId, 84_532);
  assert.ok(pay.data.includes(encodePassRequest(7, 3).slice(2)));
});

test("a sponsor never covers more than the price", () => {
  assert.deepEqual(priceFor(pass("10", 60_000_000n), true), { pays: 40_000_000n, sponsored: 60_000_000n });
  assert.deepEqual(priceFor(pass("5", 60_000_000n), true), { pays: 0n, sponsored: 50_000_000n });
  assert.deepEqual(priceFor(pass("10", 60_000_000n)), { pays: 100_000_000n, sponsored: 0n });
});

test("amounts are written without losing anything", () => {
  assert.equal(usdcText(105_000_000n), "10.5");
  assert.equal(usdcText(1n), "0.0000001");
  assert.equal(usdcText(0n), "0");
});

test("the linking message is the length the contract expects", () => {
  // The contract writes this length into what it checks. 35 + 56 + 34.
  assert.equal(new TextEncoder().encode(linkMessage(PERSON)).length, 125);
});

test("one wallet's transactions take turns, and different wallets don't wait for each other", async () => {
  const log: string[] = [];
  const job = (name: string, ms: number, fail = false) => async () => {
    log.push(`${name} starts`);
    await new Promise((done) => setTimeout(done, ms));
    log.push(`${name} ends`);
    if (fail) throw new Error(name);
    return name;
  };
  const results = await Promise.allSettled([
    inTurn("studio", job("first", 30, true)),
    inTurn("studio", job("second", 5)),
    inTurn("buyer", job("other", 1)),
  ]);
  assert.deepEqual(results.map((r) => r.status), ["rejected", "fulfilled", "fulfilled"]);
  assert.ok(log.indexOf("second starts") > log.indexOf("first ends"));
  assert.ok(log.indexOf("other ends") < log.indexOf("first ends"));

  // A wallet window someone walked away from doesn't block them for good.
  void inTurn("stuck", () => new Promise(() => {}), 10);
  assert.equal(await inTurn("stuck", job("after", 1), 10), "after");
});

test("a full server is worth asking again, and a refusal isn't", () => {
  assert.equal(isBusy({ code: -32004, message: "preflight queue full; retry later" }), true);
  assert.equal(isBusy({ response: { status: 503 } }), true);
  for (const no of [{ code: -32602, message: "invalid" }, { response: { status: 400 } }, new Error("no"), null]) {
    assert.equal(isBusy(no), false);
  }
});

test("a refund says where it's going, and nobody delivering it can change that", () => {
  const word = (hex: string) => hex.padStart(64, "0");
  const buyer = "393cdf35ad383f30fafb4de530b796df6cf570db";
  const header = "00000001" + "0000001b" + "00000006" + word("1") + word("2") + word("3") + word("0") + "000007d0" + "000007d0";
  const message = `0x${header}00000001${word("4")}${word(buyer)}${word((1_003_700).toString(16))}${word("5")}${word("0").repeat(3)}` as const;
  assert.deepEqual(readBurn(message), { toDomain: 6, recipient: `0x${buyer}`, units: 1_003_700n, sender: word("5") });
  assert.equal(readBurn("0x00"), null);
  assert.equal(readBurn(message.replace(word(buyer), `1${word(buyer).slice(1)}`) as `0x${string}`), null, "not an EVM address");
});

test("Grantis is only asked about things buyers do, and a no means the wallet pays", async () => {
  const asked: string[] = [];
  const api = (status: number, body: unknown) => ({
    apiUrl: "https://api.test/",
    fetch: (async (url: string) => (asked.push(url), new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch,
  });
  const yes = grantisPaysFees(api(200, { status: "PENDING", hash: "ab" }));
  assert.equal(await yes("approve", "AAAA"), null);
  assert.deepEqual(asked, []);
  assert.deepEqual(await yes("buy", "AAAA"), { status: "PENDING", hash: "ab" });
  assert.deepEqual(asked, ["https://api.test/v1/gasless/stellar"]);
  assert.equal(await grantisPaysFees(api(429, { error: "daily_limit" }))("buy", "AAAA"), null);
  assert.deepEqual(await deliverRefund(1, api(200, { state: "waiting" })), { state: "waiting" });
  assert.deepEqual(await deliverRefund(1, api(503, { error: "gasless_off" })), { state: "unavailable" });
});
