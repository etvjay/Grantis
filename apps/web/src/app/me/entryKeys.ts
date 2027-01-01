import { createEntryKey, entryKeyOf } from "@grantis-stellar/sdk/studio";

/**
 * The key that makes entry codes, one for each ID, kept on this device. It can open doors with
 * passes that already exist. It can't move money or change anything.
 */
const STORAGE_KEY = "grantis:entry-keys";
const memory = new Map<string, string>();

function all(): Record<string, string> {
  try {
    return (JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string>) ?? {};
  } catch {
    return {};
  }
}

const secretFor = (person: string) => memory.get(person) ?? all()[person] ?? null;

/** This device's secret for an ID, but only if it's the one the ID is using. */
export function entrySecret(person: string, entryKey: string): string | null {
  const secret = secretFor(person);
  try {
    return secret && entryKeyOf(secret) === entryKey ? secret : null;
  } catch {
    return null;
  }
}

/** The public half of this device's key for an ID, made if there isn't one yet. */
export function deviceKey(person: string): string {
  const existing = secretFor(person);
  if (existing) return entryKeyOf(existing);
  const made = createEntryKey();
  memory.set(person, made.secret);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all(), [person]: made.secret }));
  } catch {
    // It works until the page closes.
  }
  return made.publicKey;
}
