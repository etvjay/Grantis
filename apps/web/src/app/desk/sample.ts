/**
 * A made-up studio that lives in this browser tab, so anyone can press every button without a
 * wallet. It answers the same calls as the real client and follows the contract's rules.
 */
import { Keypair } from "@stellar/stellar-sdk";
import {
  STUDIO_CONTRACT_ID,
  SOURCE_CHAINS,
  STUDIO_ERRORS,
  createEntryKey,
  priceFor,
  readEntryCode,
  usdcUnits,
  verifyEntryCode,
  type PassTerms,
  type Person,
  type RefundReason,
  type Studio,
  type StudioClient,
  type StudioOrder,
  type StudioPass,
  type TeamMember,
  type Wallet,
} from "@grantis-stellar/sdk/studio";
import { DAY, nowSeconds } from "./text.ts";

const CONTRACT = "CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526";
const account = (n: number) => Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(n) as unknown as Buffer).publicKey();
const evm = (n: number) => `0x${n.toString(16).padStart(2, "0").repeat(20)}`;

export const SAMPLE_STUDIO = account(1);
export const SAMPLE_BUYER = account(20);
const ADA = account(2);
const BEN = account(3);
const HANA = account(4);
const SPONSOR = account(5);

interface World {
  studios: Map<string, Studio>;
  passes: Map<number, StudioPass>;
  versions: Map<string, PassTerms>;
  orders: Map<number, StudioOrder>;
  team: TeamMember[];
  people: Map<string, Person>;
  lastCode: Map<number, number>;
  entrySecret: string;
}

const refuse = (code: number): never => {
  throw new Error(STUDIO_ERRORS[code][1]);
};

/** The same pseudo-random numbers every time, so the sample looks the same for everyone. */
function dice(seed: number) {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

const NAMES = [
  "maya", "tobi-a", "lin", "sofia-r", "kwame", "june", "petra", "omar", "ines", "dayo", "marcus", "yuki",
  "elif", "noor", "sam-k", "ruth", "andre", "zainab", "theo", "mila",
];

function build(): World {
  const now = nowSeconds();
  const roll = dice(4_211);
  const key = createEntryKey();
  const evening = new Date((now + 12 * DAY) * 1000);
  evening.setHours(18, 0, 0, 0);
  const night = Math.floor(evening.getTime() / 1000);

  const world: World = {
    studios: new Map([
      [
        SAMPLE_STUDIO,
        {
          address: SAMPLE_STUDIO,
          handle: "northstar",
          title: "Northstar Design Studio",
          about: "Small classes for working designers. Every place is approved by a person, so the room stays the right size.",
          since: now - 64 * DAY,
        },
      ],
    ]),
    passes: new Map(),
    versions: new Map(),
    orders: new Map(),
    team: [
      { address: ADA, studio: SAMPLE_STUDIO, name: "Ada Okafor", role: "Instructor", approvalsPerDay: 0, checksIn: true, active: true, since: now - 60 * DAY },
      { address: BEN, studio: SAMPLE_STUDIO, name: "Ben Ruiz", role: "Instructor", approvalsPerDay: 0, checksIn: true, active: true, since: now - 41 * DAY },
      { address: SAMPLE_BUYER, studio: SAMPLE_STUDIO, name: "Maya Lind", role: "Guest critic", approvalsPerDay: 0, checksIn: false, active: true, since: now - 33 * DAY },
      { address: HANA, studio: SAMPLE_STUDIO, name: "Hana Sato", role: "Front desk", approvalsPerDay: 10, checksIn: true, active: true, since: now - 52 * DAY },
    ],
    people: new Map(),
    lastCode: new Map(),
    entrySecret: key.secret,
  };

  const add = (id: number, terms: PassTerms, extra: Partial<StudioPass> = {}) => {
    world.passes.set(id, { id, studio: SAMPLE_STUDIO, version: 1, onSale: true, taken: 0, mostTaken: 0, terms, sponsorship: null, ...extra });
    world.versions.set(`${id}:1`, terms);
  };
  const plain = { visits: 0, places: 0, minPeople: 0, joinBy: 0, startsAt: 0 };
  add(84, {
    ...plain,
    title: "Design Systems Cohort",
    about: "Thirty days of building a design system with five other people, and someone who has shipped three of them.",
    includes: ["Two live classes a week", "A critique of your own work", "The studio, whenever it’s open"],
    price: "10",
    days: 30,
    places: 14,
    shares: [{ to: ADA, percent: 30 }, { to: SAMPLE_BUYER, percent: 10 }],
  });
  add(74, {
    ...plain,
    title: "Five-class pack",
    about: "Drop into any five evening classes. Good if your weeks never look the same.",
    includes: ["Any five evening classes", "Materials"],
    price: "25",
    days: 60,
    visits: 5,
    shares: [{ to: ADA, percent: 20 }, { to: BEN, percent: 20 }],
  });
  add(34, {
    ...plain,
    title: "Portfolio Night",
    about: "Bring one project. Leave with honest notes from three people who hire.",
    includes: ["Fifteen minutes on your work", "Notes you can keep", "Dinner"],
    price: "12",
    days: 1,
    visits: 1,
    places: 12,
    minPeople: 6,
    joinBy: night - 2 * DAY,
    startsAt: night,
    shares: [{ to: BEN, percent: 40 }],
  });
  add(60, {
    ...plain,
    title: "First visit",
    about: "See the room and sit in on a class before you decide.",
    includes: ["One class", "Coffee"],
    price: "0",
    days: 14,
    visits: 1,
    shares: [],
  });
  world.passes.get(84)!.sponsorship = { sponsor: SPONSOR, each: usdcUnits("5"), left: usdcUnits("15"), reserved: 0n, helped: 2 };

  world.passes.get(74)!.sponsorship = { sponsor: SAMPLE_BUYER, each: usdcUnits("10"), left: usdcUnits("30"), reserved: 0n, helped: 1 };

  const wallets: Wallet[] = NAMES.map((_, i) =>
    i % 4 === 3 ? { kind: "evm", address: evm(60 + i) } : { kind: "stellar", address: account(20 + i) },
  );
  NAMES.forEach((handle, i) => {
    const address = account(20 + i);
    world.people.set(address, {
      address,
      handle,
      entryKey: i === 0 ? key.publicKey : "00".repeat(32),
      wallets: wallets[i].kind === "evm" ? [wallets[i]] : i === 0 ? [{ kind: "evm", address: evm(0xa1) }] : [],
      since: now - 50 * DAY,
    });
  });

  let next = 84_000_000_000;
  const put = (o: {
    pass: number; who: number; opened: number; answered?: number; status?: "approved" | "refunded";
    reason?: RefundReason; given?: boolean; help?: boolean; by?: string; visited?: number; lastVisit?: number;
  }) => {
    const pass = world.passes.get(o.pass)!;
    const holder = wallets[o.who];
    const price = usdcUnits(pass.terms.price);
    const sponsored = o.help ? usdcUnits("5") : 0n;
    const paid = o.given ? 0n : price - sponsored;
    const closedAt = o.answered ?? 0;
    const beginsAt = closedAt && o.status === "approved" ? Math.max(closedAt, pass.terms.startsAt) : 0;
    const chainKey = holder.kind === "evm" ? (["base-sepolia", "avalanche-fuji", "ethereum-sepolia"] as const)[o.who % 3] : null;
    next += Math.floor(roll() * 9_000_000_000) + 1;
    const order: StudioOrder = {
      id: next,
      passId: o.pass,
      version: 1,
      terms: pass.terms,
      studio: SAMPLE_STUDIO,
      payer: o.given
        ? { kind: "stellar", address: SAMPLE_STUDIO, chain: null, chainKey: null }
        : { ...holder, chain: chainKey && SOURCE_CHAINS[chainKey], chainKey },
      holder,
      paid,
      sponsored,
      cuts: o.given ? [] : cutsOf(pass.terms, paid + sponsored, o.status === "approved"),
      status: o.status ?? "held",
      reason: o.reason ?? null,
      given: Boolean(o.given),
      contract: STUDIO_CONTRACT_ID,
      openedAt: o.opened,
      answerBy: pass.terms.minPeople ? pass.terms.joinBy + DAY : o.opened + DAY,
      closedAt,
      closedBy: closedAt && o.reason !== "expired" ? (o.by ?? SAMPLE_STUDIO) : null,
      beginsAt,
      expiresAt: beginsAt ? beginsAt + pass.terms.days * DAY : 0,
      visited: o.visited ?? 0,
      lastVisit: o.lastVisit ?? 0,
    };
    world.orders.set(order.id, order);
    if (order.status !== "refunded") {
      pass.taken += 1;
      pass.mostTaken = Math.max(pass.mostTaken, pass.taken);
    }
    return order;
  };

  // Forty days of ordinary business.
  for (let i = 0; i < 26; i++) {
    const answered = now - Math.floor((1.2 + i * 1.5 + roll()) * DAY);
    const who = 1 + Math.floor(roll() * (NAMES.length - 1));
    const pass = roll() < 0.56 ? 84 : roll() < 0.72 ? 74 : 60;
    const sent = i % 8 === 5;
    const visited = sent ? 0 : pass === 60 ? 1 : Math.min(pass === 74 ? 4 : 11, Math.floor(roll() * 6) + 1);
    put({
      pass, who, opened: answered - Math.floor(roll() * 9 * 3_600) - 600, answered,
      status: sent ? "refunded" : "approved",
      reason: sent ? (i === 13 ? "expired" : "declined") : undefined,
      by: i % 3 === 0 ? HANA : undefined,
      help: pass === 84 && !sent && (i === 4 || i === 9),
      visited,
      lastVisit: visited ? now - Math.floor(roll() * 5 * DAY) - 3_600 : 0,
    });
  }
  put({ pass: 84, who: 9, opened: now - 9 * DAY, answered: now - 9 * DAY, status: "approved", given: true, visited: 2, lastVisit: now - 2 * DAY });
  // Maya, whose side of things the sample also shows.
  put({ pass: 84, who: 0, opened: now - 8 * DAY - 9_000, answered: now - 8 * DAY, status: "approved", visited: 3, lastVisit: now - 1.1 * DAY });
  put({ pass: 74, who: 0, opened: now - 70 * DAY, answered: now - 69 * DAY, status: "approved", visited: 5, lastVisit: now - 20 * DAY });
  put({ pass: 34, who: 0, opened: now - 2 * DAY });
  // Waiting now.
  for (const [who, pass, hours, help] of [[14, 84, 21, false], [7, 74, 6.5, false], [17, 84, 2.2, true], [11, 60, 0.4, false]] as const) {
    put({ pass, who, opened: now - Math.floor(hours * 3_600), help });
  }
  for (const who of [2, 5, 8, 12]) put({ pass: 34, who, opened: now - Math.floor((1 + roll() * 2) * DAY) });
  world.passes.get(84)!.sponsorship!.reserved = usdcUnits("5");
  return world;
}

function cutsOf(terms: PassTerms, amount: bigint, paid: boolean) {
  return terms.shares
    .map((s) => ({ to: s.to, amount: (amount * BigInt(Math.round(s.percent * 100))) / 10_000n, paid }))
    .filter((c) => c.amount > 0n);
}

let world: World | null = null;
const current = () => (world ??= build());
export function resetSample() {
  world = null;
  window.dispatchEvent(new Event(CHANGED));
}
export const CHANGED = "grantis-studio-updated";
/** The secret behind the sample buyer's entry codes. It opens nothing real. */
export const sampleEntrySecret = () => current().entrySecret;

/** What each sample door code should show, for trying the scanner. */
export function sampleDoorOrders(): { maya: StudioOrder | undefined; ended: StudioOrder | undefined; waiting: StudioOrder | undefined } {
  const mine = [...current().orders.values()].filter((o) => o.holder.address === SAMPLE_BUYER);
  return {
    maya: mine.find((o) => o.passId === 84),
    ended: mine.find((o) => o.passId === 74),
    waiting: mine.find((o) => o.status === "held"),
  };
}

const beat = () => new Promise((done) => setTimeout(done, 420));
const fakeHash = () => "0".repeat(64);

export function sampleClient(me: string): StudioClient {
  const find = (id: number) => current().orders.get(id) ?? refuse(12);
  const pass = (id: number) => current().passes.get(id) ?? refuse(5);
  const save = (o: StudioOrder) => current().orders.set(o.id, o);
  const done = async <T extends object>(extra = {} as T) => {
    await beat();
    return { txHash: fakeHash(), ...extra };
  };
  const answerer = (o: StudioOrder) => {
    if (o.studio !== me && !current().team.some((m) => m.address === me && m.active && m.approvalsPerDay > 0)) refuse(17);
  };
  const back = (o: StudioOrder, reason: RefundReason) => {
    const p = pass(o.passId);
    current().passes.set(p.id, {
      ...p,
      taken: p.taken - 1,
      sponsorship: p.sponsorship && o.sponsored ? { ...p.sponsorship, left: p.sponsorship.left + o.sponsored } : p.sponsorship,
    });
    save({ ...o, status: "refunded", reason, closedAt: nowSeconds(), closedBy: me });
  };
  const start = (o: StudioOrder): StudioOrder => {
    const now = nowSeconds();
    const terms = o.terms as PassTerms;
    const beginsAt = Math.max(now, terms.startsAt);
    return {
      ...o, status: "approved", closedAt: now, closedBy: me, beginsAt,
      expiresAt: beginsAt + terms.days * DAY, cuts: o.cuts.map((c) => ({ ...c, paid: true })),
    };
  };
  const place = (p: StudioPass, holder: Wallet, paid: bigint, sponsored: bigint): StudioOrder => {
    const now = nowSeconds();
    const id = Math.floor(Math.random() * 1e12) + 1;
    current().passes.set(p.id, { ...p, taken: p.taken + 1, mostTaken: Math.max(p.mostTaken, p.taken + 1) });
    return {
      id, passId: p.id, version: p.version, terms: p.terms, studio: p.studio,
      payer: { kind: "stellar", address: me, chain: null, chainKey: null }, holder, paid, sponsored,
      cuts: cutsOf(p.terms, paid + sponsored, false), contract: STUDIO_CONTRACT_ID, status: "held", reason: null, given: false,
      openedAt: now, answerBy: p.terms.minPeople ? p.terms.joinBy + DAY : now + DAY, closedAt: 0, closedBy: null,
      beginsAt: 0, expiresAt: 0, visited: 0, lastVisit: 0,
    };
  };
  const notHere = async (): Promise<never> => {
    await beat();
    throw new Error("This is only a sample, so it can’t do that. Make a test wallet to try it for real.");
  };
  const studioOrders = (studio: string) =>
    [...current().orders.values()].filter((o) => o.studio === studio).sort((a, b) => b.openedAt - a.openedAt);
  const handleOf = (wallet: string) =>
    [...current().people.values()].find((p) => p.address === wallet || p.wallets.some((w) => w.address === wallet))?.handle;

  return {
    contractId: CONTRACT,
    async saveStudio({ handle, title, about = "" }) {
      const before = current().studios.get(me);
      current().studios.set(me, { address: me, handle, title, about, since: before?.since ?? nowSeconds() });
      return done();
    },
    async savePass(terms, passId = 0) {
      const id = passId || Math.floor(Math.random() * 1e9);
      const before = current().passes.get(id);
      const version = (before?.version ?? 0) + 1;
      current().passes.set(id, before ? { ...before, version, terms } : { id, studio: me, version, onSale: true, taken: 0, mostTaken: 0, terms, sponsorship: null });
      current().versions.set(`${id}:${version}`, terms);
      return done({ passId: id });
    },
    async setOnSale(passId, onSale) {
      current().passes.set(passId, { ...pass(passId), onSale });
      return done();
    },
    async saveMember({ wallet, name, role = "", approvalsPerDay = 0, checksIn = false }) {
      const team = current().team;
      const before = team.find((m) => m.address === wallet);
      const member = { address: wallet, studio: me, name, role, approvalsPerDay, checksIn, active: true, since: before?.since ?? nowSeconds() };
      current().team = before ? team.map((m) => (m === before ? member : m)) : [...team, member];
      return done();
    },
    async removeMember(wallet) {
      current().team = current().team.map((m) => (m.address === wallet ? { ...m, active: false } : m));
      return done();
    },
    async give(passId, holder) {
      const o = { ...start(place(pass(passId), { kind: "stellar", address: holder }, 0n, 0n)), given: true };
      save(o);
      return done({ orderId: o.id });
    },
    async cancel(orderId) {
      const o = find(orderId);
      if (o.status !== "approved") refuse(28);
      back(o, "cancelled");
      return done();
    },
    async approve(orderId) {
      const o = find(orderId);
      answerer(o);
      if (o.status !== "held") refuse(13);
      if (pass(o.passId).mostTaken < (o.terms?.minPeople ?? 0)) refuse(16);
      const next = start(o);
      save(next);
      return done({ expiresAt: next.expiresAt });
    },
    async decline(orderId) {
      const o = find(orderId);
      answerer(o);
      if (o.status !== "held") refuse(13);
      back(o, "declined");
      return done();
    },
    async refund(orderId) {
      back(find(orderId), "expired");
      return done();
    },
    async buy({ passId, holder, withHelp }) {
      const p = pass(passId);
      if (p.terms.places && p.taken >= p.terms.places) refuse(9);
      const { pays, sponsored } = priceFor(p, withHelp);
      const o = place(p, { kind: "stellar", address: holder ?? me }, pays, sponsored);
      save(o);
      return done({ orderId: o.id });
    },
    preparePayment: () => {
      throw new Error("This is only a sample.");
    },
    getTransfer: notHere,
    open: notHere,
    getRefund: notHere,
    async sponsor(passId, { each, places }) {
      const p = pass(passId);
      const units = usdcUnits(each);
      current().passes.set(passId, {
        ...p,
        sponsorship: { sponsor: me, each: units, left: (p.sponsorship?.left ?? 0n) + units * BigInt(places), reserved: p.sponsorship?.reserved ?? 0n, helped: p.sponsorship?.helped ?? 0 },
      });
      return done();
    },
    async takeBackSponsorship(passId) {
      const p = pass(passId);
      current().passes.set(passId, { ...p, sponsorship: p.sponsorship && { ...p.sponsorship, left: 0n } });
      return done();
    },
    async savePerson({ handle = "", entryKey }) {
      const before = current().people.get(me);
      current().people.set(me, { address: me, handle, entryKey, wallets: before?.wallets ?? [], since: before?.since ?? nowSeconds() });
      return done();
    },
    setEntryKey: async () => done(),
    linkEvm: notHere,
    inviteWallet: async () => done(),
    acceptInvite: notHere,
    async unlink(person, wallet) {
      const p = current().people.get(person);
      if (p) current().people.set(person, { ...p, wallets: p.wallets.filter((w) => w.address !== wallet) });
      return done();
    },
    async checkIn(input) {
      const code = typeof input === "string" ? readEntryCode(input) : input;
      if (!code) throw new Error("That isn’t a Grantis entry code.");
      const o = find(code.orderId);
      const now = nowSeconds();
      if (o.status !== "approved") refuse(28);
      if (now >= o.expiresAt) refuse(29);
      const visits = o.terms?.visits ?? 0;
      if (visits && o.visited >= visits) refuse(31);
      if (Math.abs(now - code.time) > 120 || code.time <= (current().lastCode.get(o.id) ?? 0)) refuse(32);
      const owner = current().people.get(o.holder.address);
      if (!owner || !verifyEntryCode(code, CONTRACT, owner.entryKey)) refuse(25);
      current().lastCode.set(o.id, code.time);
      save({ ...o, visited: o.visited + 1, lastVisit: now });
      return done({ visited: o.visited + 1 });
    },
    getStudio: async (address) => current().studios.get(address) ?? null,
    async findStudio(handle) {
      const studio = [...current().studios.values()].find((s) => s.handle === handle);
      return studio ? { owner: studio.address, payTo: studio.address, studio } : null;
    },
    getPass: async (id) => current().passes.get(id) ?? null,
    getPasses: async (studio) => [...current().passes.values()].filter((p) => p.studio === studio),
    getOrder: async (id) => current().orders.get(id) ?? null,
    getMember: async (_, wallet) => current().team.find((m) => m.address === wallet) ?? null,
    async getPerson(wallet) {
      return [...current().people.values()].find((p) => p.address === wallet || p.wallets.some((w) => w.address === wallet)) ?? null;
    },
    async getAccess(passId, wallet) {
      const o = [...current().orders.values()].find((x) => x.passId === passId && x.holder.address === wallet && x.status === "approved");
      return { active: Boolean(o && o.expiresAt > nowSeconds()), expiresAt: o?.expiresAt ?? 0 };
    },
    listRefunds: async () => [],
    getTransactions: async () => ({ visits: [] }),
    async loadStudio(address) {
      const orders = studioOrders(address);
      const names: Record<string, string> = {};
      for (const o of orders) {
        const handle = handleOf(o.holder.address);
        if (handle) names[o.holder.address] = handle;
      }
      return {
        studio: current().studios.get(address) ?? null,
        passes: [...current().passes.values()].filter((p) => p.studio === address),
        orders,
        team: [...current().team],
        names,
        olderOrders: 0,
      };
    },
    async loadBuyer(address) {
      const person = address ? (current().people.get(address) ?? null) : null;
      const wallets = [address, ...(person?.wallets.map((w) => w.address) ?? [])];
      const all = [...current().orders.values()].sort((a, b) => b.openedAt - a.openedAt);
      return {
        person,
        linkedTo: null,
        invitedBy: null,
        orders: all.filter((o) => wallets.includes(o.holder.address) || wallets.includes(o.payer.address)),
        passes: Object.fromEntries(current().passes),
        studios: Object.fromEntries(current().studios),
        work: current().team.filter((m) => m.active && m.address === address),
        earnings: all.filter((o) => o.cuts.some((c) => c.to === address)),
        sponsoring: [...current().passes.values()].filter((p) => p.sponsorship?.sponsor === address),
      };
    },
  };
}
