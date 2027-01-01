import assert from "node:assert/strict";
import test from "node:test";
import { cleanName } from "@grantis-stellar/sdk/escrow";
import { createEntryKey, makeEntryCode, readEntryCode, usdcUnits, type PassTerms, type Person, type StudioOrder, type StudioPass } from "@grantis-stellar/sdk/studio";
import { SAMPLE_BUYER, SAMPLE_STUDIO, resetSample, sampleClient, sampleDoorOrders, sampleEntrySecret } from "../src/app/desk/sample.ts";
import { daily, earnedBy, members, moneySince, statementCsv, waiting } from "../src/app/desk/stats.ts";
import { DAY, canSendBack, closedBecause, condition, money, nameFrom, needsPeople, passFromSlug, passPath, promise, refundText, remaining, slug, standing, why } from "../src/app/desk/text.ts";
import { problemsWith } from "../src/app/studio/problems.ts";
import { judge } from "../src/app/studio/doorRules.ts";
import { normalizeLegacyPath, parseRoute } from "../src/routing/router.ts";

(globalThis as { window?: unknown }).window ??= { dispatchEvent: () => true };
const NOW = 1_800_000_000;
const TERMS: PassTerms = { title: "Cohort", about: "", includes: [], price: "10", days: 30, visits: 0, places: 0, minPeople: 0, joinBy: 0, startsAt: 0, shares: [] };
const order = (o: Partial<StudioOrder> = {}): StudioOrder => ({
  contract: "CSTUDIO", id: 1, passId: 7, version: 1, terms: TERMS, studio: "GSTUDIO", payer: { kind: "stellar", address: "GMAYA", chain: null, chainKey: null },
  holder: { kind: "stellar", address: "GMAYA" }, paid: usdcUnits("10"), sponsored: 0n, cuts: [], status: "held", reason: null, given: false,
  openedAt: NOW - 3_600, answerBy: NOW + 23 * 3_600, closedAt: 0, closedBy: null, beginsAt: 0, expiresAt: 0, visited: 0, lastVisit: 0, ...o,
});
const approved = (o: Partial<StudioOrder> = {}) =>
  order({ status: "approved", closedAt: NOW - 60, beginsAt: NOW - 60, expiresAt: NOW + 30 * DAY, ...o });
const pass = (p: Partial<StudioPass> = {}): StudioPass => ({ id: 7, studio: "GSTUDIO", version: 1, onSale: true, taken: 0, mostTaken: 0, terms: TERMS, sponsorship: null, ...p });

test("money is shown to the cent and never rounded up", () => {
  assert.deepEqual(["10", "10.5", "0.005", "1234.56"].map((v) => money(usdcUnits(v))), ["10", "10.50", "0", "1,234.56"]);
});

test("a pass explains itself in a sentence", () => {
  assert.equal(promise(TERMS), "Come as often as you like for 30 days, starting when the studio says yes.");
  assert.equal(promise({ ...TERMS, visits: 5, days: 60 }), "5 visits, good for 60 days from when the studio says yes.");
  assert.equal(promise({ ...TERMS, visits: 1, days: 14 }), "One visit, any time in the 14 days after the studio says yes.");
  assert.match(promise({ ...TERMS, visits: 1, days: 1, startsAt: NOW }), /^One day, from /);
  assert.equal(condition(TERMS), null);
  assert.match(condition({ ...TERMS, minPeople: 5, joinBy: NOW }) ?? "", /^Goes ahead if 5 people join by .* money back\.$/);
});

test("an order says where it stands, and when the money can go back", () => {
  assert.equal(standing(order(), NOW).text, "Waiting");
  assert.equal(standing(order({ answerBy: NOW - 1 }), NOW).text, "Refund due");
  assert.equal(standing(approved(), NOW).text, "Active");
  assert.equal(standing(approved({ expiresAt: NOW }), NOW).text, "Ended");
  assert.equal(standing(approved({ terms: { ...TERMS, visits: 2 }, visited: 2 }), NOW).text, "Used up");
  assert.equal(standing(order({ status: "refunded", reason: "cancelled" }), NOW).text, "Cancelled");
  assert.match(remaining(approved({ terms: { ...TERMS, visits: 5 }, visited: 3 }), NOW), /^2 visits left, until /);

  assert.equal(canSendBack(order(), pass(), NOW), false);
  assert.equal(canSendBack(order({ answerBy: NOW - 1 }), pass(), NOW), true);
  const small = order({ terms: { ...TERMS, minPeople: 5, joinBy: NOW - 1 } });
  assert.equal(needsPeople(small, pass({ mostTaken: 3 })), 2);
  assert.equal(canSendBack(small, pass({ mostTaken: 3 }), NOW), true);
  assert.equal(canSendBack(small, pass({ mostTaken: 5 }), NOW), false);
});

test("a pass says why you have it", () => {
  assert.match(why(approved(), "Northstar", ["GMAYA"]), /^You paid 10 USDC on .* and Northstar said yes on /);
  assert.match(why(approved({ given: true }), "Northstar", ["GMAYA"]), /^Northstar gave you this pass on /);
  assert.match(why(approved({ payer: { kind: "stellar", address: "GAUNT", chain: null, chainKey: null } }), "Northstar", ["GMAYA"]), /^Someone paid/);
  assert.match(why(order({ status: "refunded", reason: "declined", closedAt: NOW }), "Northstar", ["GMAYA"]), /The studio said no, so the money went back\.$/);
  assert.equal(refundText("sold-out"), "It sold out while the payment was on its way");
});

test("a studio's name suggests an ID it can really have", () => {
  assert.equal(nameFrom("Maya’s Studio"), "mayas-studio");
  assert.equal(nameFrom("  Ọláolú & Co: AI film!  "), "olaolu-co-ai-film");
  assert.equal(nameFrom("Maya’s Studio", 2), "mayas-studio-2");
  assert.equal(nameFrom("日本語"), "", "nothing to suggest, so they type their own");
  for (const turn of [1, 2, 19]) {
    const long = nameFrom("The Very Long Name of a School for Making Films", turn);
    assert.equal(cleanName(long), long);
  }
});

test("links use the pass's name, and its number when two share one", () => {
  const one = pass({ id: 1, terms: { ...TERMS, title: "Café & Critique!" } });
  const old = pass({ id: 2, onSale: false, terms: { ...TERMS, title: "Café & Critique!" } });
  assert.equal(slug(one.terms.title), "cafe-critique");
  assert.equal(passPath("north", one, [old, one]), "/@north/cafe-critique");
  assert.equal(passPath("north", old, [old, one]), "/@north/2");
  assert.equal(passFromSlug([old, one], "2"), old);
  assert.equal(passFromSlug([old, one], "nothing"), undefined);
  assert.equal(slug("教室"), "pass");
  assert.equal(closedBecause(pass({ taken: 2, terms: { ...TERMS, places: 2 } }), NOW), "Sold out");
});

test("the studio's sums add up", () => {
  const cuts = [{ to: "GADA", amount: usdcUnits("3"), paid: true }, { to: "GBEN", amount: usdcUnits("1"), paid: false }];
  const orders = [
    approved({ id: 1, cuts }),
    approved({ id: 2, closedAt: NOW - 40 * DAY, sponsored: usdcUnits("5"), paid: usdcUnits("5") }),
    approved({ id: 3, given: true, paid: 0n }),
    order({ id: 4, status: "refunded", reason: "declined", closedAt: NOW - 5 }),
    order({ id: 5, cuts: [{ to: "GADA", amount: usdcUnits("3"), paid: false }] }),
  ];
  const month = moneySince(orders, NOW - 30 * DAY);
  assert.deepEqual([month.sales, month.cameIn, month.team, month.kept, month.sentBack], [1, usdcUnits("10"), usdcUnits("3"), usdcUnits("7"), usdcUnits("10")]);
  assert.equal(moneySince(orders, 0).cameIn, usdcUnits("20"));
  assert.deepEqual(earnedBy(orders, "GADA"), { paid: usdcUnits("3"), coming: usdcUnits("3"), sales: 1 });
  assert.deepEqual(earnedBy(orders, "GBEN"), { paid: 0n, coming: 0n, sales: 0 });
  assert.deepEqual(waiting(orders).map((o) => o.id), [5]);
  const days = daily(orders, 30, NOW);
  assert.equal(days.length, 30);
  assert.equal(days.reduce((n, d) => n + d.amount, 0n), usdcUnits("10"));
  assert.equal(members({ orders, names: { GMAYA: "maya" } }, NOW)[0].orders.length, 3);
});

test("a spreadsheet can't be tricked into running a name as a formula", () => {
  const book = { studio: null, passes: [], team: [], olderOrders: 0, names: { GMAYA: "=cmd" }, orders: [approved({ terms: { ...TERMS, title: 'Night, "late"' } })] };
  const [, row] = statementCsv(book, String).split("\n");
  assert.ok(row.includes("'=cmd"));
  assert.ok(row.includes('"Night, ""late"""'));
});

test("the pass form catches what the contract would refuse", () => {
  const ok = { ...TERMS, title: "Night" };
  assert.deepEqual(problemsWith(ok, NOW), {});
  const wrong = (change: Partial<PassTerms>) => Object.keys(problemsWith({ ...ok, ...change }, NOW));
  assert.deepEqual(wrong({ title: " " }), ["title"]);
  assert.deepEqual(wrong({ price: "ten" }), ["price"]);
  assert.deepEqual(wrong({ price: "1.0000001" }), ["price"]);
  assert.deepEqual(wrong({ days: 91 }), ["days"]);
  assert.deepEqual(wrong({ startsAt: NOW - 1 }), ["startsAt"]);
  assert.deepEqual(wrong({ minPeople: 3 }), ["joinBy"]);
  assert.deepEqual(wrong({ startsAt: NOW + DAY, joinBy: NOW + 2 * DAY }), ["joinBy"]);
  assert.deepEqual(wrong({ places: 2, minPeople: 3, joinBy: NOW + DAY }), ["minPeople"]);
  assert.deepEqual(wrong({ shares: [{ to: "a", percent: 60 }, { to: "b", percent: 50 }] }), ["shares"]);
});

test("the door tells one problem from another", () => {
  const contractId = sampleClient(SAMPLE_STUDIO).contractId;
  const phone = createEntryKey();
  const person: Person = { address: "GMAYA", handle: "maya", entryKey: phone.publicKey, wallets: [], since: 0 };
  const code = (time = NOW, secret = phone.secret) => readEntryCode(makeEntryCode(secret, contractId, 1, time))!;
  const ask = (o: StudioOrder | null, c = code(), who: Person | null = person, studio = "GSTUDIO") =>
    judge({ order: o, person: who, code: c, studio, contractId, now: NOW }).title;
  const good = approved();
  assert.equal(ask(good), "Let them in");
  assert.equal(ask(null), "There’s no such pass");
  assert.equal(ask(good, code(), person, "GOTHER"), "Not for this studio");
  assert.equal(ask(order()), "Not approved yet");
  assert.equal(ask(order({ status: "refunded", reason: "declined" })), "This pass was sent back");
  assert.equal(ask(approved({ expiresAt: NOW })), "This pass has ended");
  assert.equal(ask(approved({ beginsAt: NOW + 2 * DAY })), "Too early");
  assert.equal(ask(approved({ terms: { ...TERMS, visits: 1 }, visited: 1, lastVisit: NOW - 90 })), "Already used");
  assert.equal(ask(approved({ terms: { ...TERMS, visits: 3 }, visited: 3, lastVisit: NOW - 90 })), "No visits left");
  assert.equal(ask(good, code(NOW - 121)), "An old code");
  assert.equal(ask(good, code(NOW, createEntryKey().secret)), "Not from their phone");
  assert.equal(ask(good, code(), null), "Can’t tell whose this is");
  assert.equal(ask(approved({ lastVisit: NOW - 100, visited: 1 })), "They just came in");
});

test("the sample studio follows the contract's rules", async () => {
  resetSample();
  const studio = sampleClient(SAMPLE_STUDIO);
  const book = await studio.loadStudio(SAMPLE_STUDIO);
  const night = book.passes.find((p) => p.terms.minPeople > 0)!;
  const early = book.orders.find((o) => o.passId === night.id && o.status === "held")!;
  await assert.rejects(studio.approve(early.id), /Not enough people/);
  const first = waiting(book.orders)[0];
  await studio.approve(first.id);
  await assert.rejects(studio.approve(first.id), /already approved/);
  await assert.rejects(sampleClient(SAMPLE_BUYER).decline(early.id), /isn't allowed/);

  const { maya, ended } = sampleDoorOrders();
  const now = Math.floor(Date.now() / 1000);
  const code = makeEntryCode(sampleEntrySecret(), studio.contractId, maya!.id, now);
  assert.equal((await studio.checkIn(code)).visited, maya!.visited + 1);
  await assert.rejects(studio.checkIn(code), /too old or was already used/);
  await assert.rejects(studio.checkIn(makeEntryCode(sampleEntrySecret(), studio.contractId, ended!.id, now)), /run out/);
  const mine = await sampleClient(SAMPLE_BUYER).loadBuyer(SAMPLE_BUYER);
  assert.ok(mine.orders.length >= 3 && mine.work.length === 1 && mine.sponsoring.length === 1);
});

test("old links still lead somewhere", () => {
  assert.equal(normalizeLegacyPath("/app/passes"), "/app/me");
  assert.equal(normalizeLegacyPath("/app/sample"), "/app/sample/studio");
  assert.equal(normalizeLegacyPath("/pay/@maya"), "/@maya");
  assert.deepEqual(parseRoute("/r/ncyw-fgds", ""), { kind: "order", code: "NCYWFGDS" });
  assert.equal(parseRoute(`/r/esc_${"0".repeat(64)}`, "").kind, "receipt");
  assert.deepEqual(parseRoute("/@north/first-visit", ""), { kind: "front", handle: "north", slug: "first-visit" });
  assert.deepEqual(parseRoute(`/pay/base-sepolia/0x${"ab".repeat(32)}`, ""), { kind: "travel", chain: "base-sepolia", hash: `0x${"ab".repeat(32)}` });
  assert.deepEqual(parseRoute("/app/sample/studio/passes/12", ""), { kind: "app", space: "studio", page: "passes", id: "12", at: null, sample: true });
  assert.equal(parseRoute(`/app/at/G${"A".repeat(55)}/door`, "").kind, "app");
  assert.equal(parseRoute(`/app/at/G${"A".repeat(55)}/money`, "").kind, "not-found");
});
