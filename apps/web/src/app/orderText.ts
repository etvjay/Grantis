import type { OrderRow } from "../state/orderList";

/** Whose eyes an order is seen through. */
export type Side = "studio" | "buyer";

type Order = Pick<OrderRow, "status" | "kind" | "short" | "buyer" | "payer" | "deadline" | "resolvedAt" | "pass" | "paidFrom">;

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const count = (n: number) => WORDS[n] ?? String(n);

/** Paid by one wallet, for another. */
export const isGift = (o: Order) => o.payer !== o.buyer;
/** You paid for this one, and someone else gets in. */
export const isFromMe = (o: Order, mine: string[]) => isGift(o) && mine.includes(o.payer) && !mine.includes(o.buyer);

/** Still open, and the studio still has time. */
export const isWaiting = (o: Order, now: number) => o.status === "held" && now <= o.deadline;
/** Nobody answered in time. All that's left is sending the money back. */
export const isOverdue = (o: Order, now: number) => o.status === "held" && now > o.deadline;
export const canApprove = (o: Order, now: number) => isWaiting(o, now) && !o.short;

/** "3:40 PM tomorrow", in the visitor's own time. */
export function clockTime(at: number, now: number, timeZone?: string): string {
  const day = (t: number) =>
    new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });
  const time = new Date(at * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  if (day(at) === day(now)) return `${time} today`;
  if (day(at) === day(now + 86_400)) return `${time} tomorrow`;
  return `${time} on ${day(at)}`;
}

export const dayOf = (at: number, timeZone?: string) =>
  new Date(at * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone });

export function timeLeft(deadline: number, now: number): string {
  const minutes = Math.floor((deadline - now) / 60);
  if (minutes < 1) return "Under a minute left";
  return minutes < 60 ? `${minutes} min left` : `${Math.floor(minutes / 60)}h left`;
}

export function headline(side: Side, orders: Order[], now: number, mine: string[] = [], timeZone?: string) {
  const overdue = orders.filter((o) => isOverdue(o, now)).length;
  const late = overdue && `${count(overdue)} ${overdue === 1 ? "order" : "orders"} ran out of time and can go back to the buyer.`;
  if (side === "studio") {
    const waiting = orders.filter((o) => isWaiting(o, now));
    if (!orders.length) {
      return { title: "No orders yet", note: "Share your checkout link and paid orders will show up here." };
    }
    if (!waiting.length) return { title: "Nobody is waiting", note: late || "You’ve answered every order." };
    const people = new Set(waiting.map((o) => o.buyer)).size;
    const first = Math.min(...waiting.map((o) => o.deadline));
    const which = waiting.length === 1 ? "They need" : "The first needs";
    return {
      title: people === 1 ? "One person is waiting" : `${count(people)} people are waiting`,
      note: `${which} an answer by ${clockTime(first, now, timeZone)}.`,
    };
  }

  const active = orders.filter((o) => o.pass?.active && !isFromMe(o, mine)).length;
  const given = orders.filter((o) => o.pass?.active && isFromMe(o, mine)).length;
  const held = orders.filter((o) => isWaiting(o, now)).length;
  if (!orders.length) {
    return { title: "No passes yet", note: "Places you’ve paid for show up here." };
  }
  return {
    title: active ? "You’re in" : held ? "Waiting for a yes" : given ? "They’re in" : "No active passes",
    note: [
      active && `${count(active)} active ${active === 1 ? "pass" : "passes"}.`,
      given && `${count(given)} ${given === 1 ? "pass" : "passes"} you paid for someone else.`,
      held && `${count(held)} ${held === 1 ? "order is" : "orders are"} waiting for a studio.`,
      late,
    ]
      .filter(Boolean)
      .join(" ") || "Nothing is being held for you.",
  };
}

export type Tone = "waiting" | "good" | "done";

/** The word at the end of a row. */
export function rowStatus(o: Order, side: Side, now: number, mine: string[] = []): { text: string; tone: Tone } {
  if (isOverdue(o, now)) return { text: "Ran out of time", tone: "waiting" };
  if (o.status === "held") return { text: timeLeft(o.deadline, now), tone: "waiting" };
  if (o.status === "refunded") return { text: "Refunded", tone: "done" };
  if (side === "studio") return { text: "Approved", tone: "good" };
  if (!o.pass) return { text: "Approved", tone: "good" };
  return o.pass.active ? { text: isFromMe(o, mine) ? "They’re in" : "You’re in", tone: "good" } : { text: "Pass ended", tone: "done" };
}

/** A refund to another chain lands once the buyer collects it. The dashboard can't see whether they have. */
export const mayNeedCollecting = (o: Order, side: Side) =>
  side === "buyer" && o.kind === "crosschain" && o.status === "refunded";

/** What the card says about an order: label, then answer. */
export function facts(
  o: Order,
  side: Side,
  now: number,
  wallets: string[] = [],
  timeZone?: string,
): [string, string][] {
  const mine = side === "studio";
  const fromMe = isFromMe(o, wallets);
  const forMe = isGift(o) && !fromMe;
  const home = o.kind === "crosschain" ? ` to ${o.paidFrom}` : "";
  if (o.status === "approved") {
    return [
      ["Payment", mine ? "Paid to you" : "Paid to the studio"],
      [
        "Access",
        mine
          ? "30-day pass started"
          : !o.pass
            ? "Can’t check right now"
            : `${o.pass.active ? "Until" : "Ended"} ${dayOf(o.pass.expiresAt, timeZone)}`,
      ],
    ];
  }
  if (o.status === "refunded") {
    return [
      ["Payment", home ? `Refund sent${home}` : mine ? "Back with the buyer" : forMe ? "Back with whoever paid" : "Back in your wallet"],
      ["Access", "No pass"],
      ["Why", o.resolvedAt > o.deadline ? "Nobody answered in time" : mine ? "You declined" : "The studio declined"],
    ];
  }
  if (isOverdue(o, now)) {
    return [
      ["Payment", "Held in escrow"],
      ["Access", "No pass"],
      ["What’s left", mine ? "Sending it back" : "Getting it back"],
    ];
  }
  return [
    ["Payment", "Held in escrow"],
    ...(o.short
      ? ([["Why you can’t approve", "It’s less than 10 USDC"]] as [string, string][])
      : ([
          [
            mine ? "If you approve" : "If they approve",
            mine ? "You’re paid and their 30-day pass starts" : fromMe ? "Their 30-day pass starts" : "Your 30-day pass starts",
          ],
        ] as [string, string][])),
    [mine ? "If you decline" : "If they decline", `All of it goes back${home || (mine ? "" : forMe ? " to whoever paid" : " to you")}`],
    [mine ? "Answer by" : "They have until", clockTime(o.deadline, now, timeZone)],
  ];
}
