/** What the studio's numbers add up to. Pure, so it can be tested. */
import type { StudioBook, StudioOrder, TeamMember } from "@grantis-stellar/sdk/studio";
import { DAY, isActive } from "./text.ts";

export const total = (order: StudioOrder) => order.paid + order.sponsored;
export const toTeam = (order: StudioOrder) =>
  order.cuts.reduce((sum, c) => sum + (c.paid ? c.amount : 0n), 0n);
const sum = (orders: readonly StudioOrder[], of: (o: StudioOrder) => bigint) =>
  orders.reduce((n, o) => n + of(o), 0n);

export interface MoneySummary {
  /** Approved sales. */
  sales: number;
  cameIn: bigint;
  team: bigint;
  kept: bigint;
  sentBack: bigint;
}

/** Money from orders answered since a time. */
export function moneySince(orders: readonly StudioOrder[], since: number): MoneySummary {
  const closed = orders.filter((o) => o.closedAt >= since);
  const approved = closed.filter((o) => o.status === "approved" && !o.given);
  const cameIn = sum(approved, total);
  const team = sum(approved, toTeam);
  return {
    sales: approved.length,
    cameIn,
    team,
    kept: cameIn - team,
    sentBack: sum(closed.filter((o) => o.status === "refunded"), total),
  };
}

export const waiting = (orders: readonly StudioOrder[]) =>
  orders.filter((o) => o.status === "held").sort((a, b) => a.answerBy - b.answerBy);

/** Approved sales for each of the last `days` days, oldest first. */
export function daily(orders: readonly StudioOrder[], days: number, now: number): { start: number; amount: bigint; sales: number }[] {
  const midnight = new Date(now * 1000);
  midnight.setHours(0, 0, 0, 0);
  const today = Math.floor(midnight.getTime() / 1000);
  const out = Array.from({ length: days }, (_, i) => ({ start: today - (days - 1 - i) * DAY, amount: 0n, sales: 0 }));
  for (const o of orders) {
    if (o.status !== "approved" || o.given) continue;
    const slot = out[days - 1 - Math.ceil((today - o.closedAt) / DAY)];
    if (slot) {
      slot.amount += total(o);
      slot.sales += 1;
    }
  }
  return out;
}

export interface Member {
  wallet: string;
  name: string | null;
  orders: StudioOrder[];
  /** Passes that work right now. */
  active: StudioOrder[];
  spent: bigint;
  visits: number;
  lastVisit: number;
}

/** Everyone who holds or has held a pass, people with a working one first. */
export function members(book: Pick<StudioBook, "orders" | "names">, now: number): Member[] {
  const people = new Map<string, Member>();
  for (const o of book.orders) {
    if (o.status !== "approved") continue;
    const wallet = o.holder.address;
    const m = people.get(wallet) ?? {
      wallet, name: book.names[wallet] ?? null, orders: [], active: [], spent: 0n, visits: 0, lastVisit: 0,
    };
    m.orders.push(o);
    if (isActive(o, now)) m.active.push(o);
    m.spent += total(o);
    m.visits += o.visited;
    m.lastVisit = Math.max(m.lastVisit, o.lastVisit);
    people.set(wallet, m);
  }
  return [...people.values()].sort(
    (a, b) => Number(b.active.length > 0) - Number(a.active.length > 0) || b.orders[0].closedAt - a.orders[0].closedAt,
  );
}

export interface Earned {
  paid: bigint;
  /** From orders the studio hasn't answered. */
  coming: bigint;
  sales: number;
}

export function earnedBy(orders: readonly StudioOrder[], wallet: string): Earned {
  const out: Earned = { paid: 0n, coming: 0n, sales: 0 };
  for (const o of orders) {
    for (const cut of o.cuts) {
      if (cut.to !== wallet) continue;
      if (o.status === "approved" && cut.paid) {
        out.paid += cut.amount;
        out.sales += 1;
      } else if (o.status === "held") out.coming += cut.amount;
    }
  }
  return out;
}

export const canApprove = (m: TeamMember) => m.active && m.approvalsPerDay > 0;
export const canOpenDoor = (m: TeamMember) => m.active && (m.checksIn || m.approvalsPerDay > 0);

/** The studio's statement as a spreadsheet file. */
export function statementCsv(book: StudioBook, code: (id: number) => string): string {
  const cell = (value: string) => {
    // A name that starts like a formula must stay text when a spreadsheet opens it.
    const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const amount = (units: bigint) => `${units / 10_000_000n}.${(units % 10_000_000n).toString().padStart(7, "0")}`;
  const rows = book.orders.map((o) => [
    code(o.id),
    new Date(o.openedAt * 1000).toISOString(),
    o.closedAt ? new Date(o.closedAt * 1000).toISOString() : "",
    o.terms?.title ?? "",
    book.names[o.holder.address] ?? "",
    o.holder.address,
    o.payer.chain?.name ?? "Stellar",
    o.status === "held" ? "waiting" : o.given ? "given" : o.status,
    amount(o.paid),
    amount(o.sponsored),
    amount(toTeam(o)),
    amount(o.status === "approved" ? total(o) - toTeam(o) : 0n),
  ]);
  const head = ["order", "opened", "answered", "pass", "name", "wallet", "paid from", "status", "paid", "sponsored", "to team", "to studio"];
  return [head, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}
