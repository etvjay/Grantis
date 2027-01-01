import assert from "node:assert/strict";
import test from "node:test";
import { canApprove, clockTime, facts, headline, mayNeedCollecting, rowStatus, timeLeft } from "../src/app/orderText.ts";

const NOW = Date.UTC(2026, 11, 31, 20, 0) / 1000; // Thu Dec 31, 9 PM in Lagos
const LAGOS = "Africa/Lagos";
const order = (over = {}) => ({
  status: "held" as const,
  kind: "stellar" as const,
  short: false,
  buyer: "GA",
  payer: "GA",
  deadline: NOW + 19 * 3600,
  resolvedAt: 0,
  paidFrom: "Stellar",
  ...over,
});

test("the studio headline counts people, not orders, and names the first deadline", () => {
  const two = [order(), order({ buyer: "GB", deadline: NOW + 23 * 3600 })];
  assert.deepEqual(headline("studio", two, NOW, [], LAGOS), {
    title: "Two people are waiting",
    note: "The first needs an answer by 4:00 PM tomorrow.",
  });
  assert.equal(headline("studio", [order(), order()], NOW, [], LAGOS).title, "One person is waiting");
  assert.equal(headline("studio", [order()], NOW, [], LAGOS).note, "They need an answer by 4:00 PM tomorrow.");
  assert.equal(headline("studio", [], NOW).title, "No orders yet");
  assert.equal(headline("studio", [order({ status: "approved" })], NOW).title, "Nobody is waiting");
});

test("an order past its deadline is never shown as waiting, and can't be approved", () => {
  const late = order({ deadline: NOW - 1 });
  assert.deepEqual(headline("studio", [late], NOW), {
    title: "Nobody is waiting",
    note: "One order ran out of time and can go back to the buyer.",
  });
  assert.equal(rowStatus(late, "studio", NOW).text, "Ran out of time");
  assert.equal(canApprove(late, NOW), false);
  assert.equal(canApprove(order({ short: true }), NOW), false);
  assert.equal(canApprove(order(), NOW), true);
});

test("a buyer is only told they're in when the pass says so", () => {
  const approved = order({ status: "approved" });
  const pass = { active: true, expiresAt: NOW + 30 * 86_400 };
  assert.equal(headline("buyer", [{ ...approved, pass }], NOW).title, "You’re in");
  assert.equal(headline("buyer", [approved], NOW).title, "No active passes");
  assert.equal(rowStatus({ ...approved, pass: { ...pass, active: false } }, "buyer", NOW).text, "Pass ended");
  assert.deepEqual(facts(approved, "buyer", NOW)[1], ["Access", "Can’t check right now"]);
  assert.deepEqual(facts({ ...approved, pass }, "buyer", NOW, [], LAGOS)[1], ["Access", "Until January 30"]);
});

test("refunds name the chain the money goes back to", () => {
  const base = order({ kind: "crosschain", paidFrom: "Base Sepolia" });
  assert.deepEqual(facts(base, "studio", NOW)[2], ["If you decline", "All of it goes back to Base Sepolia"]);
  assert.deepEqual(facts({ ...base, status: "refunded", resolvedAt: NOW }, "studio", NOW)[0], [
    "Payment",
    "Refund sent to Base Sepolia",
  ]);
  const refunded = { ...base, status: "refunded" as const, resolvedAt: NOW };
  assert.equal(mayNeedCollecting(refunded, "buyer"), true);
  assert.equal(mayNeedCollecting(refunded, "studio"), false);
  assert.equal(mayNeedCollecting({ ...refunded, kind: "stellar" }, "buyer"), false);
});

test("times are plain, in the visitor's own day", () => {
  assert.equal(timeLeft(NOW + 19 * 3600 + 59, NOW), "19h left");
  assert.equal(timeLeft(NOW + 45 * 60, NOW), "45 min left");
  assert.equal(timeLeft(NOW + 20, NOW), "Under a minute left");
  assert.equal(clockTime(NOW + 3600, NOW, LAGOS), "10:00 PM today");
  assert.equal(clockTime(NOW + 4 * 3600, NOW, LAGOS), "1:00 AM tomorrow");
  assert.equal(clockTime(NOW + 72 * 3600, NOW, LAGOS), "9:00 PM on Jan 3");
});

test("when one wallet pays for another, each of them is told the truth", () => {
  const gift = order({ payer: "GS", status: "approved", pass: { active: true, expiresAt: NOW + 30 * 86_400 } });
  assert.equal(headline("buyer", [gift], NOW, ["GS"]).title, "They’re in");
  assert.equal(headline("buyer", [gift], NOW, ["GA"]).title, "You’re in");
  assert.equal(rowStatus(gift, "buyer", NOW, ["GS"]).text, "They’re in");
  assert.equal(rowStatus(gift, "buyer", NOW, ["GA"]).text, "You’re in");
  const held = { ...gift, status: "held" as const, pass: undefined };
  assert.deepEqual(facts(held, "buyer", NOW, ["GS"]).slice(1, 3), [
    ["If they approve", "Their 30-day pass starts"],
    ["If they decline", "All of it goes back to you"],
  ]);
  assert.deepEqual(facts(held, "buyer", NOW, ["GA"])[2], ["If they decline", "All of it goes back to whoever paid"]);
});
