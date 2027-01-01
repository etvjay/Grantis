import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { inTurn, isBusy } from "../escrow/soroban.js";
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
