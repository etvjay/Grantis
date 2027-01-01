/** Turning what the contract stores into plain objects, and back. */
import { StrKey, type xdr } from "@stellar/stellar-sdk";
import { SOURCE_CHAINS, evmWord, sourceChainByDomain, type Hex, type SourceChain } from "../escrow/circle.js";
import { arg, toHex, usdcUnits } from "../escrow/soroban.js";
import type {
  PassTerms,
  Person,
  RefundReason,
  Sponsorship,
  Studio,
  StudioOrder,
  StudioPass,
  TeamMember,
  Wallet,
} from "./types.js";

type Raw = Record<string, unknown>;

export const isEvm = (address: string) => /^0x[0-9a-fA-F]{40}$/.test(address);
export const walletOf = (address: string): Wallet => ({
  kind: isEvm(address) ? "evm" : "stellar",
  address: isEvm(address) ? address.toLowerCase() : address,
});

export function walletArg({ kind, address }: Wallet): xdr.ScVal {
  return kind === "evm"
    ? arg.variant("Evm", arg.bytes(evmWord(address)))
    : arg.variant("Stellar", arg.address(address));
}

const evmFrom = (word: unknown) => `0x${toHex((word as Uint8Array).slice(12))}`;

function readWallet(raw: unknown): Wallet {
  const [kind, value] = raw as [string, unknown];
  return kind === "Evm" ? { kind: "evm", address: evmFrom(value) } : { kind: "stellar", address: String(value) };
}

/** Seven-decimal units as a plain amount: 105000000n is "10.5". */
export function usdcText(units: bigint): string {
  const whole = units / 10_000_000n;
  const rest = (units % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
  return rest ? `${whole}.${rest}` : String(whole);
}

const MAP = {
  Studio: (a: string) => arg.variant("Studio", arg.address(a)),
  Pass: (id: number) => arg.variant("Pass", arg.u32(id)),
  Terms: (id: number, version: number) => arg.variant("Terms", arg.u32(id), arg.u32(version)),
  Order: (id: number) => arg.variant("Order", arg.u64(BigInt(id))),
  Member: (studio: string, wallet: string) => arg.variant("Member", arg.address(studio), arg.address(wallet)),
  Pot: (id: number) => arg.variant("Pot", arg.u32(id)),
  Person: (a: string) => arg.variant("Person", arg.address(a)),
  LinkedTo: (w: Wallet) => arg.variant("LinkedTo", walletArg(w)),
  Invite: (a: string) => arg.variant("Invite", arg.address(a)),
  Count: (list: xdr.ScVal) => arg.variant("Count", list),
  Page: (list: xdr.ScVal, n: number) => arg.variant("Page", list, arg.u32(n)),
};
/** Where things are in the contract's storage. */
export const key = MAP;

export const list = {
  studioOrders: (a: string) => arg.variant("StudioOrders", arg.address(a)),
  walletOrders: (w: Wallet) => arg.variant("WalletOrders", walletArg(w)),
  teamOrders: (a: string) => arg.variant("TeamOrders", arg.address(a)),
  studioPasses: (a: string) => arg.variant("StudioPasses", arg.address(a)),
  sponsorPasses: (a: string) => arg.variant("SponsorPasses", arg.address(a)),
  team: (a: string) => arg.variant("Team", arg.address(a)),
  workplaces: (a: string) => arg.variant("Workplaces", arg.address(a)),
};

export function termsArg(t: PassTerms): xdr.ScVal {
  return arg.struct({
    title: arg.string(t.title.trim()),
    about: arg.string(t.about.trim()),
    includes: arg.list(t.includes.map((line) => arg.string(line.trim()))),
    price: arg.i128(usdcUnits(t.price)),
    days: arg.u32(t.days),
    visits: arg.u32(t.visits),
    places: arg.u32(t.places),
    min_people: arg.u32(t.minPeople),
    join_by: arg.u64(BigInt(t.joinBy)),
    starts_at: arg.u64(BigInt(t.startsAt)),
    shares: arg.list(
      t.shares.map((s) => arg.struct({ to: arg.address(s.to), bps: arg.u32(Math.round(s.percent * 100)) })),
    ),
  });
}

export function readTerms(raw: unknown): PassTerms {
  const t = raw as Raw;
  return {
    title: String(t.title),
    about: String(t.about),
    includes: (t.includes as unknown[]).map(String),
    price: usdcText(BigInt(t.price as bigint)),
    days: Number(t.days),
    visits: Number(t.visits),
    places: Number(t.places),
    minPeople: Number(t.min_people),
    joinBy: Number(t.join_by),
    startsAt: Number(t.starts_at),
    shares: (t.shares as Raw[]).map((s) => ({ to: String(s.to), percent: Number(s.bps) / 100 })),
  };
}

export function readStudio(address: string, raw: unknown): Studio | null {
  const s = raw as Raw | null;
  return (
    s && {
      address,
      handle: String(s.handle),
      title: String(s.title),
      about: String(s.about),
      since: Number(s.since),
    }
  );
}

export function readPot(raw: unknown): Sponsorship | null {
  const p = raw as Raw | null;
  return (
    p && {
      sponsor: String(p.sponsor),
      each: BigInt(p.each as bigint),
      left: BigInt(p.left as bigint),
      reserved: BigInt(p.reserved as bigint),
      helped: Number(p.helped),
    }
  );
}

export function readPass(id: number, raw: unknown, terms: unknown, pot: unknown): StudioPass {
  const p = raw as Raw;
  return {
    id,
    studio: String(p.studio),
    version: Number(p.terms),
    onSale: Boolean(p.on_sale),
    taken: Number(p.taken),
    mostTaken: Number(p.most_taken),
    terms: readTerms(terms),
    sponsorship: readPot(pot),
  };
}

const REASONS: (RefundReason | null)[] = [
  null,
  "declined",
  "expired",
  "too-few-people",
  "unreadable",
  "terms-changed",
  "sold-out",
  "not-on-sale",
  "underpaid",
  "cancelled",
];

export function readOrder(contract: string, id: number, raw: unknown, terms: unknown): StudioOrder {
  const o = raw as Raw;
  const [from, ...payer] = o.payer as [string, ...unknown[]];
  const chain = from === "Chain" ? sourceChainByDomain(Number(payer[0])) : null;
  const studio = String(o.studio);
  const paid = BigInt(o.paid as bigint);
  const sponsored = BigInt(o.sponsored as bigint);
  const payerAddress = from === "Chain" ? evmFrom(payer[1]) : String(payer[0]);
  return {
    contract,
    id,
    passId: Number(o.pass_id),
    version: Number(o.terms),
    terms: terms ? readTerms(terms) : null,
    studio,
    payer: {
      kind: from === "Chain" ? "evm" : "stellar",
      address: payerAddress,
      chain,
      chainKey: (Object.keys(SOURCE_CHAINS) as SourceChain[]).find((c) => SOURCE_CHAINS[c] === chain) ?? null,
    },
    holder: readWallet(o.holder),
    paid,
    sponsored,
    cuts: (o.cuts as Raw[]).map((c) => ({
      to: String(c.to),
      amount: BigInt(c.amount as bigint),
      paid: Boolean(c.paid),
    })),
    status: (["held", "approved", "refunded"] as const)[Number(o.status)],
    reason: REASONS[Number(o.reason)] ?? null,
    given: paid + sponsored === 0n && payerAddress === studio && o.opened_at === o.closed_at,
    openedAt: Number(o.opened_at),
    answerBy: Number(o.answer_by),
    closedAt: Number(o.closed_at),
    closedBy: o.closed_by ? String(o.closed_by) : null,
    beginsAt: Number(o.begins_at),
    expiresAt: Number(o.expires_at),
    visited: Number(o.visited),
    lastVisit: Number(o.last_visit),
  };
}

export function readMember(studio: string, address: string, raw: unknown): TeamMember {
  const m = raw as Raw;
  return {
    address,
    studio,
    name: String(m.name),
    role: String(m.role),
    approvalsPerDay: Number(m.approvals_per_day),
    checksIn: Boolean(m.checks_in),
    active: Boolean(m.active),
    since: Number(m.since),
  };
}

export function readPerson(address: string, raw: unknown): Person | null {
  const p = raw as Raw | null;
  return (
    p && {
      address,
      handle: String(p.handle),
      entryKey: toHex(p.entry_key as Uint8Array),
      wallets: (p.wallets as unknown[]).map(readWallet),
      since: Number(p.since),
    }
  );
}

/** Tells the contract what a payment from another chain is for. */
export function encodePassRequest(passId: number, version: number, holder?: string): Hex {
  const number = (n: number) => n.toString(16).padStart(8, "0");
  if (holder && !StrKey.isValidEd25519PublicKey(holder)) {
    throw new Error("The pass can go to the wallet that pays, or to a Stellar account that starts with G.");
  }
  const who = holder ? toHex(StrKey.decodeEd25519PublicKey(holder)) : "0".repeat(64);
  return `0x02${number(passId)}${number(version)}${holder ? "01" : "00"}${who}`;
}
