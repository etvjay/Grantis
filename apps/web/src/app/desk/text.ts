/** How passes, orders and money are put into words. Pure, so it can be tested. */
import type { PassTerms, RefundReason, StudioOrder, StudioPass } from "@grantis-stellar/sdk/studio";

export const DAY = 86_400;
export const nowSeconds = () => Math.floor(Date.now() / 1000);

/** 105000000n is "10.50", 100000000n is "10". Cuts anything smaller than a cent. */
export function money(units: bigint): string {
  const cents = units / 100_000n;
  const whole = (cents / 100n).toLocaleString("en-US");
  const rest = Number(cents % 100n);
  return rest ? `${whole}.${String(rest).padStart(2, "0")}` : whole;
}
export const usdc = (units: bigint) => `${money(units)} USDC`;
export const priceText = (price: string) => (Number(price) === 0 ? "Free" : `${price} USDC`);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export const shortWallet = (address: string) =>
  address.length > 14 ? `${address.slice(0, 5)}…${address.slice(-4)}` : address;

const fmt = (options: Intl.DateTimeFormatOptions) => (time: number) =>
  new Date(time * 1000).toLocaleString("en-US", options);
export const day = fmt({ month: "short", day: "numeric" });
export const fullDay = fmt({ weekday: "long", month: "long", day: "numeric" });
export const dayAndTime = fmt({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const clock = fmt({ hour: "numeric", minute: "2-digit" });

/** "3 hours", "2 days". Rounds down, so nobody is promised time they don't have. */
export function span(seconds: number): string {
  if (seconds < 60) return "under a minute";
  if (seconds < 3_600) return count(Math.floor(seconds / 60), "minute");
  if (seconds < 2 * DAY) return count(Math.floor(seconds / 3_600), "hour");
  return count(Math.floor(seconds / DAY), "day");
}

export function ago(time: number, now: number): string {
  const seconds = Math.max(0, now - time);
  return seconds < 60 ? "just now" : seconds < 7 * DAY ? `${span(seconds)} ago` : day(time);
}

/** What the pass is, in one plain sentence. */
export function promise(t: PassTerms): string {
  const length = t.days === 1 ? "one day" : `${t.days} days`;
  if (t.startsAt) {
    const visits = t.visits > 1 ? `${t.visits} visits over ${length}` : t.days === 1 ? "One day" : `${t.days} days`;
    return `${visits}, from ${dayAndTime(t.startsAt)}.`;
  }
  if (t.visits === 1) return `One visit, any time in the ${length} after the studio says yes.`;
  if (t.visits > 1) return `${t.visits} visits, good for ${length} from when the studio says yes.`;
  return `Come as often as you like for ${length}, starting when the studio says yes.`;
}

/** The condition on a class that needs enough people, or null if there isn't one. */
export function condition(t: PassTerms): string | null {
  if (!t.minPeople) return null;
  return `Goes ahead if ${count(t.minPeople, "person", "people")} join by ${dayAndTime(t.joinBy)}. If not, everyone gets their money back.`;
}

export const placesLeft = (pass: StudioPass): number | null =>
  pass.terms.places ? Math.max(0, pass.terms.places - pass.taken) : null;

/** Why someone can't buy this right now, or null if they can. */
export function closedBecause(pass: StudioPass, now: number): string | null {
  if (!pass.onSale) return "Not on sale right now";
  if (placesLeft(pass) === 0) return "Sold out";
  if (pass.terms.joinBy && now > pass.terms.joinBy) return "Joining has closed";
  return null;
}

/** Does this order still need more people before it can be approved? */
export const needsPeople = (order: StudioOrder, pass: StudioPass | undefined): number =>
  order.terms && pass ? Math.max(0, order.terms.minPeople - pass.mostTaken) : 0;

export type Tone = "wait" | "good" | "done" | "bad";
export interface Standing {
  text: string;
  tone: Tone;
}

const REFUND: Record<RefundReason, string> = {
  declined: "The studio said no",
  expired: "The studio didn’t answer in time",
  "too-few-people": "Not enough people joined",
  unreadable: "The payment didn’t say what it was for",
  "terms-changed": "The pass changed while the payment was on its way",
  "sold-out": "It sold out while the payment was on its way",
  "not-on-sale": "It went off sale while the payment was on its way",
  underpaid: "The payment was less than the price",
  cancelled: "The studio cancelled it",
};
export const refundText = (reason: RefundReason | null) => (reason ? REFUND[reason] : "Sent back");

/** True once the money can go back without the studio. */
export function canSendBack(order: StudioOrder, pass: StudioPass | undefined, now: number): boolean {
  if (order.status !== "held") return false;
  if (now > order.answerBy) return true;
  return needsPeople(order, pass) > 0 && Boolean(order.terms?.joinBy) && now > (order.terms?.joinBy ?? 0);
}

/** Where an order stands, in a couple of words. */
export function standing(order: StudioOrder, now: number): Standing {
  if (order.status === "refunded") {
    return { text: order.reason === "cancelled" ? "Cancelled" : "Sent back", tone: "done" };
  }
  if (order.status === "held") {
    return now > order.answerBy ? { text: "Refund due", tone: "bad" } : { text: "Waiting", tone: "wait" };
  }
  const visits = order.terms?.visits ?? 0;
  if (now >= order.expiresAt) return { text: "Ended", tone: "done" };
  if (visits && order.visited >= visits) return { text: "Used up", tone: "done" };
  if (now < order.beginsAt) return { text: `Starts ${day(order.beginsAt)}`, tone: "good" };
  return { text: "Active", tone: "good" };
}

export const isActive = (order: StudioOrder, now: number): boolean => {
  const visits = order.terms?.visits ?? 0;
  return order.status === "approved" && now < order.expiresAt && !(visits && order.visited >= visits);
};

/** How much is left of a pass someone holds. */
export function remaining(order: StudioOrder, now: number): string {
  const visits = order.terms?.visits ?? 0;
  const time = now < order.beginsAt ? `Starts ${dayAndTime(order.beginsAt)}` : `${span(order.expiresAt - now)} left`;
  return visits ? `${count(visits - order.visited, "visit")} left, until ${day(order.expiresAt)}` : time;
}

/** Why this person has this pass. */
export function why(order: StudioOrder, studio: string, mine: readonly string[] = []): string {
  if (order.given) return `${studio} gave you this pass on ${day(order.closedAt)}.`;
  const payer = mine.includes(order.payer.address) || order.payer.address === order.holder.address ? "You paid" : "Someone paid";
  const price = order.paid > 0n ? `${payer} ${usdc(order.paid)}` : "You asked for a free place";
  const help = order.sponsored > 0n ? `, a sponsor covered ${usdc(order.sponsored)},` : "";
  const first = `${price} on ${day(order.openedAt)}${help}`;
  if (order.status === "approved") return `${first} and ${studio} said yes on ${day(order.closedAt)}.`;
  if (order.status === "held") return `${first.replace(/,$/, "")}. ${studio} hasn’t answered yet.`;
  return `${first.replace(/,$/, "")}. ${refundText(order.reason)}, so the money went back.`;
}

/** The part of a studio's link that names a pass: "design-systems-cohort". */
export const slug = (title: string) => dashed(title) || "pass";

const dashed = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Finds a pass from its link. Two with the same title fall back to the one on sale, then the newest. */
export function passFromSlug(passes: readonly StudioPass[], wanted: string): StudioPass | undefined {
  const same = passes.filter((p) => slug(p.terms.title) === wanted);
  return same.filter((p) => p.onSale).at(-1) ?? same.at(-1) ?? passes.find((p) => String(p.id) === wanted);
}
/** The link for a pass. Uses its number when another pass on sale has the same title. */
export function passPath(handle: string, pass: StudioPass, passes: readonly StudioPass[]): string {
  const name = slug(pass.terms.title);
  return `/@${handle}/${passFromSlug(passes, name)?.id === pass.id ? name : pass.id}`;
}

/** Long text is measured in bytes by the contract, so count them the same way. */
export const byteLength = (text: string) => new TextEncoder().encode(text.trim()).length;

/** An ID to suggest for a studio's name: "Maya's Studio" becomes "mayas-studio", then "mayas-studio-2". */
export function nameFrom(title: string, turn = 1): string {
  const plain = dashed(title.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, ""));
  const end = turn > 1 ? `-${turn}` : "";
  return plain.length < 2 ? "" : plain.slice(0, 32 - end.length).replace(/-$/, "") + end;
}
