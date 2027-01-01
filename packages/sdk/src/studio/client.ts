import type { xdr } from "@stellar/stellar-sdk";
import {
  SOURCE_CHAINS,
  buildBurn,
  circleClient,
  evmWord,
  messageNonce,
  type CircleTransfer,
  type EvmCall,
  type Hex,
  type RefundDelivery,
  type SourceChain,
} from "../escrow/circle.js";
import { cleanName, createNamesClient } from "../escrow/names.js";
import {
  SorobanContract,
  arg,

  topic,
  usdcUnits,
  type ContractErrors,
  type EscrowClientOptions,
} from "../escrow/soroban.js";
import { STUDIO_CONTRACT_ID } from "./address.js";
import { readEntryCode, type EntryCode } from "./entry.js";
import type {
  BuyerBook,
  PassTerms,
  Person,
  Studio,
  StudioBook,
  StudioOrder,
  StudioPass,
  TeamMember,
  Wallet,
} from "./types.js";
import {
  encodePassRequest,
  key,
  list,
  readMember,
  readOrder,
  readPass,
  readPerson,
  readStudio,
  termsArg,
  usdcText,
  walletArg,
  walletOf,
} from "./wire.js";


export const STUDIO_ERRORS: ContractErrors = {
  1: ["BadName", "A name is 2 to 32 small letters, numbers, dashes or underscores."],
  2: ["NameTaken", "Someone already has that name. Try another."],
  3: ["BadText", "Some of the text is missing or too long."],
  4: ["NoStudio", "This wallet hasn't opened a studio yet."],
  5: ["NoPass", "There's no pass with this number."],
  6: ["BadTerms", "These terms can't work. Check the price, the days and the dates."],
  7: ["BadShares", "Shares can't add up to more than 100%, and only go to people on the team."],
  8: ["NotOnSale", "This pass isn't on sale right now."],
  9: ["SoldOut", "Every place is taken."],
  10: ["TermsChanged", "The studio just changed this pass. Look at it again before you pay."],
  11: ["JoiningClosed", "The last day to join has passed."],
  12: ["NoOrder", "There's no order with this number."],
  13: ["OrderClosed", "This order was already approved or refunded."],
  14: ["PastDeadline", "Time ran out. This payment can only go back now."],
  15: ["BeforeDeadline", "The studio still has time to answer, so this can't go back yet."],
  16: ["TooFewPeople", "Not enough people have joined yet."],
  17: ["NotAllowed", "This wallet isn't allowed to do that."],
  18: ["DailyLimit", "You've reached your approvals for today."],
  19: ["NoMember", "That wallet isn't on the team."],
  20: ["BadSponsorship", "Cover more than zero and no more than the price, for at least one place."],
  21: ["AlreadySponsored", "Someone else is already sponsoring this pass."],
  22: ["NoSponsorMoney", "There are no sponsored places left."],
  23: ["AlreadyHelped", "This wallet already has a sponsored place here."],
  24: ["NoId", "This wallet doesn't have a Grantis ID yet."],
  25: ["BadSignature", "That signature isn't from this wallet, or is for another ID."],
  26: ["NotInvited", "That ID isn't asking for this wallet."],
  27: ["TooManyWallets", "An ID holds up to 20 wallets."],
  28: ["NotApproved", "The studio hasn't approved this order."],
  29: ["PassExpired", "This pass has run out."],
  30: ["NotStarted", "This pass hasn't started yet."],
  31: ["NoVisitsLeft", "Every visit on this pass has been used."],
  32: ["OldCode", "This code is too old or was already used. Ask for a fresh one."],
  33: ["NotAPayment", "This isn't a USDC payment sent to Grantis."],
  34: ["NothingReceived", "Circle accepted the message, but no USDC arrived."],
  35: ["TeamFull", "A studio has up to 50 team members."],
};

/** What an Ethereum, Base or Avalanche wallet signs to join an ID. Free, and moves no money. */
export const linkMessage = (person: string): string =>
  `Link this wallet to my Grantis ID:\n${person}\n\nThis is free and moves no money.`;

const PAGE = 50;
/** Orders loaded at once. Older ones are counted, and open from their own link. */
const MOST_ORDERS = 400;

const order = (id: number) => arg.u64(BigInt(id));
/** Any number this wallet hasn't used. The contract makes the order's number from it. */
const salt = () => arg.u64(crypto.getRandomValues(new BigUint64Array(1))[0]);

type Sent = { txHash: string };
type Watch = { onSubmitted?: (txHash: string) => void };

export interface StudioClient {
  readonly contractId: string;

  // ---- Running a studio. The signer is the studio.
  /** Open a studio, or change its page. Takes the name if it's free. */
  saveStudio(input: { handle: string; title: string; about?: string }): Promise<Sent>;
  /** Create a pass, or change one. Orders already made keep the terms they were bought under. */
  savePass(terms: PassTerms, passId?: number): Promise<Sent & { passId: number }>;
  setOnSale(passId: number, onSale: boolean): Promise<Sent>;
  saveMember(member: {
    wallet: string;
    name: string;
    role?: string;
    approvalsPerDay?: number;
    checksIn?: boolean;
  }): Promise<Sent>;
  /** The studio can take someone off the team, and anyone can leave by naming the studio. */
  removeMember(wallet: string, studio?: string): Promise<Sent>;
  /** Give someone a pass without a payment. */
  give(passId: number, holder: string): Promise<Sent & { orderId: number }>;
  /** End an approved pass and pay everything back from the studio's wallet. */
  cancel(orderId: number): Promise<Sent>;

  // ---- Answering. The signer is the studio, or a team member with approvals left.
  /** Pay the team and the studio and start the pass, in one transaction. */
  approve(orderId: number): Promise<Sent & { expiresAt: number }>;
  /** Send the full payment back. */
  decline(orderId: number): Promise<Sent>;
  /** Send the money back once time has run out. Anyone can sign this. */
  refund(orderId: number): Promise<Sent>;

  // ---- Buying
  buy(
    input: {
      passId: number;
      /** The version the buyer was shown: `pass.version`. */
      version: number;
      /** Someone else's wallet, to pay for them. Any refund still goes to the signer. */
      holder?: string;
      /** Take a sponsored place. */
      withHelp?: boolean;
    } & Watch,
  ): Promise<Sent & { orderId: number }>;
  /**
   * The two transactions that pay from another chain. Nothing is sent. Wait for `approve` to
   * confirm before sending `pay`. Then follow it with `getTransfer`, and finish with `open`.
   */
  preparePayment(input: {
    chain: SourceChain;
    pass: Pick<StudioPass, "id" | "version" | "terms">;
    /** A Grantis ID on Stellar to hold the pass. Leave it out and the paying wallet does. */
    holder?: string;
    speed?: "fast" | "standard";
  }): { total: bigint; approve: EvmCall; pay: EvmCall };
  getTransfer(chain: SourceChain, payTxHash: string): Promise<CircleTransfer>;
  /** Turn an attested payment into an order. Safe to call again: it finds the order it became. */
  open(chain: SourceChain, transfer: { message: Hex; attestation: Hex }): Promise<{ orderId: number; txHash: string | null }>;
  /** Follow a refund from its Stellar transaction to the buyer's wallet on another chain. */
  getRefund(chain: SourceChain, refundTxHash: string): Promise<RefundDelivery>;

  // ---- Sponsoring. The signer is the sponsor.
  sponsor(passId: number, money: { each: string; places: number }): Promise<Sent>;
  takeBackSponsorship(passId: number): Promise<Sent>;

  // ---- A buyer's ID. The signer is the person, unless it says otherwise.
  savePerson(input: { handle?: string; entryKey: string }): Promise<Sent>;
  /** Show entry codes on this device from now on. A linked Stellar wallet can sign this too. */
  setEntryKey(person: string, entryKey: string): Promise<Sent>;
  /** `signature` is what the other wallet returned for `linkMessage(person)`. */
  linkEvm(wallet: string, signature: string): Promise<Sent>;
  inviteWallet(wallet: string): Promise<Sent>;
  /** Signed by the wallet that was invited. */
  acceptInvite(person: string): Promise<Sent>;
  unlink(person: string, wallet: string): Promise<Sent>;

  // ---- The door. The signer is the studio, or a team member who checks people in.
  checkIn(code: EntryCode | string): Promise<Sent & { visited: number }>;

  // ---- Reading needs no wallet. All of these throw if the network can't be reached.
  getStudio(address: string): Promise<Studio | null>;
  /** Find a studio by its name: who owns it, and its page if it has opened one. */
  findStudio(handle: string): Promise<{ owner: string; payTo: string; studio: Studio | null } | null>;
  getPass(passId: number): Promise<StudioPass | null>;
  getPasses(studio: string): Promise<StudioPass[]>;
  getOrder(orderId: number): Promise<StudioOrder | null>;
  getMember(studio: string, wallet: string): Promise<TeamMember | null>;
  /** The ID a wallet belongs to, its own or one it's linked to. */
  getPerson(wallet: string): Promise<Person | null>;
  /** Does this wallet have this pass right now? */
  getAccess(passId: number, wallet: string): Promise<{ active: boolean; expiresAt: number }>;
  /** Transactions behind an order, for as long as the network keeps them: about a week. */
  /** Orders whose money went back since this time, at any studio. Stellar remembers about a week. */
  listRefunds(since: number): Promise<number[]>;
  getTransactions(order: StudioOrder): Promise<{ pay?: string; approve?: string; refund?: string; visits: string[] }>;
  loadStudio(address: string): Promise<StudioBook>;
  /** `wallets` are ones to include even if they aren't linked to the ID. */
  loadBuyer(address: string | null, wallets?: string[]): Promise<BuyerBook>;
}

/** Everything a studio does with Grantis: passes, people, payments and the door. */
export function createStudioClient(
  options: EscrowClientOptions & { fetch?: typeof fetch; circleApiUrl?: string } = {},
): StudioClient {
  const contract = new SorobanContract(options, STUDIO_CONTRACT_ID, STUDIO_ERRORS);
  const circle = circleClient(options);
  const names = createNamesClient({ rpcUrl: options.rpcUrl, networkPassphrase: options.networkPassphrase });
  const me = () => {
    if (!options.signer) throw new Error("Pass a signer to the client to send transactions.");
    return options.signer.address;
  };
  const mine = () => arg.address(me());
  const send = async (method: string, args: xdr.ScVal[], watch?: Watch) =>
    contract.write(method, args, watch?.onSubmitted);
  const sent = async (method: string, ...args: xdr.ScVal[]): Promise<Sent> => ({
    txHash: (await send(method, args)).txHash,
  });

  /** Several lists at once. Each comes back newest last. */
  async function readLists<T>(lists: xdr.ScVal[], most = MOST_ORDERS): Promise<{ items: T[]; total: number }[]> {
    const counts = (await contract.entries(lists.map((l) => key.Count(l)))).map((n) => Number(n ?? 0));
    const wanted = counts.flatMap((count, i) => {
      const last = Math.ceil(count / PAGE);
      const first = Math.max(0, last - Math.ceil(most / PAGE));
      return Array.from({ length: last - first }, (_, n) => ({ i, page: first + n }));
    });
    const pages = await contract.entries(wanted.map((w) => key.Page(lists[w.i], w.page)));
    return counts.map((total, i) => ({
      total,
      items: pages.flatMap((page, n) => (wanted[n].i === i ? ((page ?? []) as T[]) : [])),
    }));
  }

  async function readPasses(ids: number[]): Promise<Map<number, StudioPass>> {
    const unique = [...new Set(ids)].filter((id) => id > 0);
    const raw = await contract.entries(unique.flatMap((id) => [key.Pass(id), key.Pot(id)]));
    const live = unique.flatMap((id, i) => (raw[2 * i] ? [{ id, pass: raw[2 * i], pot: raw[2 * i + 1] }] : []));
    const terms = await contract.entries(
      live.map((p) => key.Terms(p.id, Number((p.pass as Record<string, unknown>).terms))),
    );
    return new Map(live.map((p, i) => [p.id, readPass(p.id, p.pass, terms[i], p.pot)]));
  }

  async function readOrders(ids: number[]): Promise<StudioOrder[]> {
    const unique = [...new Set(ids)];
    const entries = await contract.entries(unique.map((id) => key.Order(id)));
    const found = unique.flatMap((id, i) => (entries[i] ? [{ id, raw: entries[i] as Record<string, unknown> }] : []));
    const terms = await contract.entries(
      found.map(({ raw }) => key.Terms(Number(raw.pass_id), Number(raw.terms))),
    );
    return found
      .map(({ id, raw }, i) => readOrder(contract.id, id, raw, terms[i]))
      .sort((a, b) => b.openedAt - a.openedAt);
  }

  const client: StudioClient = {
    contractId: contract.id,

    async saveStudio({ handle, title, about = "" }) {
      return sent("save_studio", mine(), arg.string(cleanName(handle)), arg.string(title.trim()), arg.string(about.trim()));
    },
    async savePass(terms, passId = 0) {
      const { txHash, value } = await send("save_pass", [mine(), arg.u32(passId), termsArg(terms)]);
      return { txHash, passId: Number(value) };
    },
    setOnSale: async (passId, onSale) => sent("set_on_sale", mine(), arg.u32(passId), arg.bool(onSale)),
    saveMember: async ({ wallet, name, role = "", approvalsPerDay = 0, checksIn = false }) =>
      sent(
        "save_member",
        mine(),
        arg.address(wallet),
        arg.string(name.trim()),
        arg.string(role.trim()),
        arg.u32(approvalsPerDay),
        arg.bool(checksIn),
      ),
    removeMember: async (wallet, studio = me()) =>
      sent("remove_member", arg.address(studio), arg.address(wallet), mine()),
    async give(passId, holder) {
      const { txHash, value } = await send("give", [mine(), arg.u32(passId), arg.address(holder), salt()]);
      return { txHash, orderId: Number(value) };
    },
    cancel: async (orderId) => sent("cancel", order(orderId)),

    async approve(orderId) {
      const { txHash, value } = await send("approve", [order(orderId), mine()]);
      return { txHash, expiresAt: Number(value) };
    },
    decline: async (orderId) => sent("decline", order(orderId), mine()),
    refund: async (orderId) => sent("refund", order(orderId)),

    async buy({ passId, version, holder, withHelp = false, onSubmitted }) {
      const args = [
        mine(),
        holder ? arg.address(holder) : mine(),
        arg.u32(passId),
        arg.u32(version),
        arg.bool(withHelp),
        salt(),
      ];
      const { txHash, value } = await send("buy", args, { onSubmitted });
      return { txHash, orderId: Number(value) };
    },
    preparePayment: ({ chain, pass, holder, speed }) =>
      buildBurn({
        chain,
        amount: pass.terms.price,
        speed,
        recipient: contract.id,
        hook: encodePassRequest(pass.id, pass.version, holder),
      }),
    getTransfer: (chain, payTxHash) => circle.getTransfer(SOURCE_CHAINS[chain].domain, payTxHash),
    async open(chain, { message, attestation }) {
      const find = async () => {
        const nonce = arg.bytes(messageNonce(message));
        const id = await contract.read("get_payment", arg.u32(SOURCE_CHAINS[chain].domain), nonce);
        return id === null || id === undefined ? null : Number(id);
      };
      const already = await find();
      if (already) return { orderId: already, txHash: null };
      try {
        const { txHash, value } = await send("open", [arg.bytes(message), arg.bytes(attestation)]);
        return { orderId: Number(value), txHash };
      } catch (error) {
        // Someone else may have delivered it in the meantime.
        const theirs = await find();
        if (theirs) return { orderId: theirs, txHash: null };
        throw error;
      }
    },
    getRefund: (chain, refundTxHash) => circle.getRefund(chain, refundTxHash),

    async sponsor(passId, { each, places }) {
      const units = usdcUnits(each);
      return sent("sponsor", mine(), arg.u32(passId), arg.i128(units), arg.i128(units * BigInt(places)));
    },
    takeBackSponsorship: async (passId) => sent("take_back_sponsorship", arg.u32(passId)),

    savePerson: async ({ handle, entryKey }) =>
      sent("save_person", mine(), arg.string(handle ? cleanName(handle) : ""), arg.bytes(entryKey)),
    setEntryKey: async (person, entryKey) =>
      sent("set_entry_key", arg.address(person), mine(), arg.bytes(entryKey)),
    async linkEvm(wallet, signature) {
      const hex = signature.replace(/^0x/, "");
      if (!/^[0-9a-f]{130}$/i.test(hex)) throw new Error("This kind of wallet can't be linked. It has to sign as an ordinary account.");
      const v = parseInt(hex.slice(128), 16);
      return sent(
        "link_evm",
        mine(),
        arg.bytes(evmWord(wallet)),
        arg.bytes(hex.slice(0, 128)),
        arg.u32(v >= 27 ? v - 27 : v),
      );
    },
    inviteWallet: async (wallet) => sent("invite_wallet", mine(), arg.address(wallet)),
    acceptInvite: async (person) => sent("accept_invite", mine(), arg.address(person)),
    unlink: async (person, wallet) => sent("unlink", arg.address(person), walletArg(walletOf(wallet)), mine()),

    async checkIn(input) {
      const code = typeof input === "string" ? readEntryCode(input) : input;
      if (!code) throw new Error("That isn't a Grantis entry code.");
      const { txHash, value } = await send("check_in", [
        order(code.orderId),
        mine(),
        arg.u64(BigInt(code.time)),
        arg.bytes(code.signature),
      ]);
      return { txHash, visited: Number(value) };
    },

    async getStudio(address) {
      return readStudio(address, (await contract.entries([key.Studio(address)]))[0]);
    },
    async findStudio(handle) {
      const record = await names.resolve(handle);
      if (!record) return null;
      return { owner: record.owner, payTo: record.payTo, studio: await client.getStudio(record.owner) };
    },
    async getPass(passId) {
      return (await readPasses([passId])).get(passId) ?? null;
    },
    async getPasses(studio) {
      const [{ items }] = await readLists<number>([list.studioPasses(studio)]);
      return [...(await readPasses(items.map(Number))).values()];
    },
    async getOrder(orderId) {
      return (await readOrders([orderId]))[0] ?? null;
    },
    async getMember(studio, wallet) {
      const [raw] = await contract.entries([key.Member(studio, wallet)]);
      return raw ? readMember(studio, wallet, raw) : null;
    },
    async getPerson(wallet) {
      const w = walletOf(wallet);
      const [linked, own] = await contract.entries([
        key.LinkedTo(w),
        ...(w.kind === "stellar" ? [key.Person(w.address)] : []),
      ]);
      if (!linked) return own ? readPerson(w.address, own) : null;
      return readPerson(String(linked), (await contract.entries([key.Person(String(linked))]))[0]);
    },
    async getAccess(passId, wallet) {
      const raw = (await contract.read("get_access", arg.u32(passId), walletArg(walletOf(wallet)))) as {
        active: boolean;
        expires_at: bigint;
      };
      return { active: raw.active, expiresAt: Number(raw.expires_at) };
    },

    async listRefunds(since) {
      const events = await contract.events([[topic("order_refunded"), "*", "*"]], since);
      return [...new Set(events.map((e) => Number(e.topics[0])))];
    },

    async getTransactions(order) {
      const id = arg.u64(BigInt(order.id));
      const [paid, closed] = await Promise.all([
        contract.events([[topic("payment_held"), id, "*"]], order.openedAt),
        order.closedAt
          ? contract.events(
              ["order_approved", "order_refunded", "checked_in"].map((name) => [topic(name), id, "*"]),
              order.closedAt,
            )
          : [],
      ]);
      const all = [...paid, ...closed];
      const last = (name: string) => all.filter((e) => e.name === name).at(-1)?.txHash;
      return {
        pay: last("payment_held"),
        approve: last("order_approved"),
        refund: last("order_refunded"),
        visits: all.filter((e) => e.name === "checked_in").map((e) => e.txHash),
      };
    },

    async loadStudio(address) {
      const [[studioRaw], [orderIds, passIds, teamWallets]] = await Promise.all([
        contract.entries([key.Studio(address)]),
        readLists<unknown>([list.studioOrders(address), list.studioPasses(address), list.team(address)]),
      ]);
      const wallets = teamWallets.items.map(String);
      const [orders, passes, members] = await Promise.all([
        readOrders(orderIds.items.map(Number)),
        readPasses(passIds.items.map(Number)),
        contract.entries(wallets.map((w) => key.Member(address, w))),
      ]);
      return {
        studio: readStudio(address, studioRaw),
        passes: [...passes.values()],
        orders,
        team: members.flatMap((m, i) => (m ? [readMember(address, wallets[i], m)] : [])),
        names: await namesOf(orders.flatMap((o) => [o.holder, o.payer])),
        olderOrders: orderIds.total - orderIds.items.length,
      };
    },

    async loadBuyer(address, others = []) {
      const starts = [...(address ? [walletOf(address)] : []), ...others.map(walletOf)];
      const [links, [own, invite]] = await Promise.all([
        contract.entries(starts.map((w) => key.LinkedTo(w))),
        address ? contract.entries([key.Person(address), key.Invite(address)]) : [null, null],
      ]);
      const linkedTo = links.find(Boolean);
      const person = linkedTo
        ? readPerson(String(linkedTo), (await contract.entries([key.Person(String(linkedTo))]))[0])
        : address
          ? readPerson(address, own)
          : null;

      const all = [...starts, ...(person ? [walletOf(person.address), ...person.wallets] : [])];
      const wallets = [...new Map(all.map((w) => [w.address, w])).values()];
      const accounts = wallets.filter((w) => w.kind === "stellar").map((w) => w.address);
      const lists = await readLists<unknown>([
        ...wallets.map((w) => list.walletOrders(w)),
        ...accounts.flatMap((a) => [list.teamOrders(a), list.sponsorPasses(a), list.workplaces(a)]),
      ]);
      const perAccount = accounts.map((account, i) => {
        const [team, sponsor, work] = lists.slice(wallets.length + 3 * i, wallets.length + 3 * i + 3);
        return { account, team, sponsor, work };
      });
      const bought = new Set(lists.slice(0, wallets.length).flatMap((l) => l.items.map(Number)));
      const earned = new Set(perAccount.flatMap((a) => a.team.items.map(Number)));
      const jobs = perAccount.flatMap((a) => a.work.items.map((studio) => [String(studio), a.account] as const));

      const [orders, members] = await Promise.all([
        readOrders([...bought, ...earned]),
        contract.entries(jobs.map(([studio, account]) => key.Member(studio, account))),
      ]);
      const sponsored = perAccount.flatMap((a) => a.sponsor.items.map(Number));
      const passes = await readPasses([...orders.map((o) => o.passId), ...sponsored]);
      const work = members.flatMap((m, i) => (m ? [readMember(jobs[i][0], jobs[i][1], m)] : []));
      const studioIds = [
        ...new Set([...orders.map((o) => o.studio), ...work.map((w) => w.studio), ...[...passes.values()].map((p) => p.studio)]),
      ];
      const studios = await contract.entries(studioIds.map((id) => key.Studio(id)));
      return {
        person,
        linkedTo: linkedTo ? String(linkedTo) : null,
        invitedBy: invite && !linkedTo ? String(invite) : null,
        orders: orders.filter((o) => bought.has(o.id)),
        passes: Object.fromEntries(passes),
        studios: Object.fromEntries(
          studioIds.flatMap((id, i) => {
            const studio = readStudio(id, studios[i]);
            return studio ? [[id, studio]] : [];
          }),
        ),
        work: work.filter((w) => w.active),
        earnings: orders.filter((o) => earned.has(o.id)),
        sponsoring: [...new Set(sponsored)].flatMap((id) => {
          const pass = passes.get(id);
          return pass?.sponsorship && accounts.includes(pass.sponsorship.sponsor) ? [pass] : [];
        }),
      };
    },
  };

  /** Names for wallets that belong to an ID with one. */
  async function namesOf(wallets: Wallet[]): Promise<Record<string, string>> {
    const unique = [...new Map(wallets.map((w) => [w.address, { kind: w.kind, address: w.address }])).values()];
    const links = await contract.entries(unique.map((w) => key.LinkedTo(w)));
    const people = unique.map((w, i) => (links[i] ? String(links[i]) : w.kind === "stellar" ? w.address : null));
    const ids = [...new Set(people.filter((p): p is string => Boolean(p)))];
    const raw = await contract.entries(ids.map((id) => key.Person(id)));
    const handles = new Map(ids.map((id, i) => [id, readPerson(id, raw[i])?.handle ?? ""]));
    return Object.fromEntries(
      unique.flatMap((w, i) => {
        const handle = people[i] && handles.get(people[i]);
        return handle ? [[w.address, handle]] : [];
      }),
    );
  }

  return client;
}

/** What the buyer pays and the sponsor covers for one place, in seven-decimal units. */
export function priceFor(pass: StudioPass, withHelp = false): { pays: bigint; sponsored: bigint } {
  const price = usdcUnits(pass.terms.price);
  const pot = pass.sponsorship;
  const sponsored = withHelp && pot ? (pot.each < price ? pot.each : price) : 0n;
  return { pays: price - sponsored, sponsored };
}

export { usdcText };
