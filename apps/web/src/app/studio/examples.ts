import type { PassTerms, StudioClient } from "@grantis-stellar/sdk/studio";
import { DAY } from "../desk/text";

/** Six in the evening, some days from now. */
function evening(days: number): number {
  const at = new Date(Date.now() + days * DAY * 1000);
  at.setHours(18, 0, 0, 0);
  return Math.floor(at.getTime() / 1000);
}

const PLAIN = { visits: 0, places: 0, minPeople: 0, joinBy: 0, startsAt: 0, shares: [] };

export const BLANK: PassTerms = { ...PLAIN, title: "", about: "", includes: [""], price: "10", days: 30 };

export const examples = (): PassTerms[] => [
  {
    ...PLAIN,
    title: "Design Systems Cohort",
    about: "Thirty days of building a design system with a small group, and someone who has shipped a few.",
    includes: ["Two live classes a week", "A critique of your own work", "The studio, whenever it’s open"],
    price: "10",
    days: 30,
    places: 12,
  },
  {
    ...PLAIN,
    title: "Five-class pack",
    about: "Drop into any five evening classes. Good if your weeks never look the same.",
    includes: ["Any five evening classes", "Materials"],
    price: "15",
    days: 60,
    visits: 5,
  },
  {
    ...PLAIN,
    title: "Portfolio Night",
    about: "Bring one project. Leave with honest notes from three people who hire.",
    includes: ["Fifteen minutes on your work", "Notes you can keep"],
    price: "5",
    days: 1,
    visits: 1,
    places: 12,
    minPeople: 2,
    joinBy: evening(12),
    startsAt: evening(14),
  },
];

export async function addExamples(client: StudioClient) {
  const made = [];
  for (const terms of examples()) made.push((await client.savePass(terms)).passId);
  return made;
}
