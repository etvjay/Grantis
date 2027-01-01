import { Keypair } from "@stellar/stellar-sdk";
import { fundTestWallet, keypairSigner, type TestBalances } from "@grantis-stellar/sdk/escrow";

/**
 * Stellar test wallets that live in this browser, for people without a wallet extension. Trying
 * both sides of an order takes two, so there can be two. They only ever hold test money, which is
 * why keeping their keys in the page is acceptable here and never would be on a real network.
 */
const STORAGE_KEY = "grantis:test-wallets";
const MOST = 2;

interface Saved {
  secrets: string[];
  active: number;
}

function read(): Saved {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
    const secrets = (saved?.secrets ?? []).filter((s) => /^S[A-Z2-7]{55}$/.test(s)).slice(0, MOST);
    return { secrets, active: Math.min(saved?.active ?? 0, Math.max(0, secrets.length - 1)) };
  } catch {
    return { secrets: [], active: 0 };
  }
}

/** Kept in memory too, so a browser that refuses storage still works for the visit. */
let saved: Saved | null = null;
const current = () => (saved ??= read());

function write(next: Saved) {
  saved = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // It lasts until the page closes.
  }
}

const addressOf = (secret: string) => Keypair.fromSecret(secret).publicKey();

export const testWallets = (): string[] => current().secrets.map(addressOf);

export function activeTestWallet(): string | null {
  const { secrets, active } = current();
  return secrets[active] ? addressOf(secrets[active]) : null;
}

export function testWalletSecret(address: string): string | null {
  return current().secrets.find((s) => addressOf(s) === address) ?? null;
}

/** The first test wallet, made if there isn't one yet. */
export function firstTestWallet(): string {
  const { secrets } = current();
  write({ secrets: secrets.length ? secrets : [Keypair.random().secret()], active: 0 });
  return activeTestWallet() as string;
}

/** The other test wallet, made if there isn't one yet: a buyer for your studio, or the reverse. */
export function otherTestWallet(): string {
  const { secrets, active } = current();
  if (secrets.length < MOST) write({ secrets: [...secrets, Keypair.random().secret()], active: secrets.length });
  else write({ secrets, active: 1 - active });
  return activeTestWallet() as string;
}

export function pickTestWallet(address: string): boolean {
  const index = testWallets().indexOf(address);
  if (index >= 0) write({ ...current(), active: index });
  return index >= 0;
}

const funding = new Map<string, Promise<TestBalances>>();

/**
 * Gets a test wallet ready to be paid, or to pay. Everything that needs it ready shares one attempt,
 * so two parts of a page never send competing transactions.
 */
export function readyTestWallet(address: string, usdc: "0" | "20"): Promise<TestBalances> {
  const secret = testWalletSecret(address);
  if (!secret) return Promise.reject(new Error("That test wallet isn’t in this browser."));
  const before = funding.get(address) ?? Promise.resolve(null);
  const next = before.catch(() => null).then(() => fundTestWallet(keypairSigner(secret), usdc));
  funding.set(address, next);
  return next;
}
