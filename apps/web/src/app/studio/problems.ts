import { usdcUnits, type PassTerms } from "@grantis-stellar/sdk/studio";
import { DAY, byteLength } from "../desk/text.ts";

/** What's wrong with the terms, by field. The contract checks all of this again. */
export function problemsWith(t: PassTerms, now: number): Partial<Record<keyof PassTerms, string>> {
  const out: Partial<Record<keyof PassTerms, string>> = {};
  const soon = (time: number) => time > now && time <= now + 60 * DAY;
  if (!t.title.trim()) out.title = "Give it a name.";
  else if (byteLength(t.title) > 60) out.title = "Keep it under 60 characters.";
  if (byteLength(t.about) > 500) out.about = "Keep it under 500 characters.";
  if (t.includes.some((line) => byteLength(line) > 80)) out.includes = "Keep each line under 80 characters.";
  try {
    if (usdcUnits(t.price) % 10n) out.price = "Use up to six decimals.";
  } catch {
    out.price = "Enter an amount, such as 10 or 2.50.";
  }
  if (t.days < 1 || t.days > 90) out.days = "From 1 to 90 days.";
  if (t.startsAt && !soon(t.startsAt)) out.startsAt = "Pick a time in the next 60 days.";
  if (t.joinBy && !soon(t.joinBy)) out.joinBy = "Pick a time in the next 60 days.";
  else if (t.joinBy && t.startsAt && t.joinBy > t.startsAt) out.joinBy = "This has to come before it starts.";
  if (t.minPeople && !t.joinBy) out.joinBy = "Pick the last day to join, so people know when they’ll hear.";
  if (t.places && t.minPeople > t.places) out.minPeople = "That’s more than the places you have.";
  if (t.shares.reduce((n, s) => n + s.percent, 0) > 100) out.shares = "The cuts add up to more than 100%.";
  else if (t.shares.some((s) => s.percent <= 0)) out.shares = "Each cut has to be more than zero.";
  return out;
}
