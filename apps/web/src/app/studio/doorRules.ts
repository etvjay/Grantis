/** What the door says about a code. Pure, so every answer can be tested. */
import { verifyEntryCode, type EntryCode, type Person, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { ago, clock, count, dayAndTime, fullDay, refundText, span } from "../desk/text.ts";

export interface Verdict {
  /** yes: let them in. ask: look twice. no: don't. */
  kind: "yes" | "ask" | "no";
  title: string;
  why: string;
}

/** A code made this long ago is refused by the contract. */
export const CODE_SECONDS = 120;
const EARLY = 43_200;
/** Coming back this soon is usually someone passing their phone back. */
const AGAIN_SECONDS = 900;

export function judge(input: {
  order: StudioOrder | null;
  /** The ID the pass belongs to. */
  person: Person | null;
  code: EntryCode;
  /** The studio at this door, and what it's called. */
  studio: string;
  otherStudio?: string | null;
  contractId: string;
  now: number;
}): Verdict {
  const { order, person, code, studio, otherStudio, contractId, now } = input;
  if (!order) return { kind: "no", title: "There’s no such pass", why: "The code points to an order that doesn’t exist." };
  if (order.studio !== studio) {
    return { kind: "no", title: "Not for this studio", why: `This pass is for ${otherStudio ?? "another studio"}.` };
  }
  if (order.status === "held") return { kind: "no", title: "Not approved yet", why: "They’ve paid, but nobody has said yes. You can answer it in Orders." };
  if (order.status === "refunded") return { kind: "no", title: "This pass was sent back", why: `${refundText(order.reason)} on ${fullDay(order.closedAt)}.` };
  if (now >= order.expiresAt) return { kind: "no", title: "This pass has ended", why: `It ran out on ${dayAndTime(order.expiresAt)}.` };
  if (now + EARLY < order.beginsAt) return { kind: "no", title: "Too early", why: `This pass starts on ${dayAndTime(order.beginsAt)}.` };
  const visits = order.terms?.visits ?? 0;
  if (visits && order.visited >= visits) {
    return {
      kind: "no",
      title: visits === 1 ? "Already used" : "No visits left",
      why: `${visits === 1 ? "They came in" : `All ${visits} visits are used. The last was`} ${ago(order.lastVisit, now)}, at ${clock(order.lastVisit)}.`,
    };
  }
  if (!person) return { kind: "no", title: "Can’t tell whose this is", why: "The pass isn’t on a Grantis ID yet. Ask them to open it in their app." };
  if (!verifyEntryCode(code, contractId, person.entryKey)) {
    return { kind: "no", title: "Not from their phone", why: "The code wasn’t made by the device that belongs to this pass." };
  }
  if (Math.abs(now - code.time) > CODE_SECONDS) {
    return { kind: "no", title: "An old code", why: "It may be a screenshot. Ask them to open their pass again. The code changes every 20 seconds." };
  }
  if (order.lastVisit && now - order.lastVisit < AGAIN_SECONDS) {
    return { kind: "ask", title: "They just came in", why: `This pass was used ${ago(order.lastVisit, now)}, at ${clock(order.lastVisit)}.` };
  }
  return {
    kind: "yes",
    title: "Let them in",
    why: visits ? `${count(visits - order.visited, "visit")} left before this one.` : `Good for another ${span(order.expiresAt - now)}.`,
  };
}
