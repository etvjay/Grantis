import {
  PREVIOUS_STUDIO_CONTRACT_ID,
  TransactionPendingError,
  createStudioClient,
  type StudioClient,
  type StudioOrder,
} from "@grantis-stellar/sdk/studio";
import { isWalletCancellationError } from "../../state/escrowRules";
import { browserWalletSigner } from "../../wallets/escrowClient";
import { feeSponsor } from "./gasless";
import { readyTestWallet, testWalletSecret } from "../../wallets/testWallet";

/** Reading needs no wallet. */
export const reader: StudioClient = createStudioClient();
/** Orders made before the contract was replaced. They can still be read, refunded and proved. */
export const earlier: StudioClient = createStudioClient({ contractId: PREVIOUS_STUDIO_CONTRACT_ID });

/** An order, and the contract it's on. */
export async function findOrder(id: number): Promise<{ order: StudioOrder; on: StudioClient } | null> {
  for (const on of [reader, earlier]) {
    const order = await on.getOrder(id);
    if (order) return { order, on };
  }
  return null;
}

const signed = new Map<string, StudioClient>();
/** A client that signs with one of the visitor's Stellar wallets. */
export function signedBy(address: string): StudioClient {
  let client = signed.get(address);
  if (!client) signed.set(address, (client = createStudioClient({ signer: browserWalletSigner(address), feeSponsor })));
  return client;
}

const ready = new Set<string>();
/** A test wallet in this browser sets itself up before its first transaction. */
export async function prepareWallet(address: string) {
  if (ready.has(address) || !testWalletSecret(address)) return;
  await readyTestWallet(address, "0");
  ready.add(address);
}

/** What to tell someone when something didn't work. */
export function problemText(error: unknown): string {
  if (error instanceof TransactionPendingError) {
    return "It was sent, but Stellar hasn’t confirmed it yet. Wait a moment and check again before you retry.";
  }
  const text = error instanceof Error ? error.message : String(error);
  if (isWalletCancellationError(error)) return "You closed the wallet without signing, so nothing happened.";
  if (/failed to fetch|network ?error|network request|load failed|timeout/i.test(text)) return "Couldn’t reach Stellar. Nothing was sent. Try again in a moment.";
  if (/Account not found|AccountMissing|doesn't exist yet/i.test(text)) {
    return "This wallet is empty. Get free test XLM from Stellar’s Friendbot first.";
  }
  // Anything long and technical helps nobody.
  return text.length > 220 || /HostError|XDR/i.test(text) ? "That didn’t go through, and nothing changed. Try again in a moment." : text.replace(/'/g, "’");
}
