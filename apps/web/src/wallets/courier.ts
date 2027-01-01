import { Keypair } from "@stellar/stellar-sdk";
import {
  createCrossChainEscrowClient,
  createEscrowClient,
  keypairSigner,
  type StellarSigner,
} from "@grantis-stellar/sdk/escrow";

/**
 * Some steps need nobody's permission: bringing an attested payment into escrow, and sending an
 * overdue refund back. The contracts ignore who calls them. So the page does it with a throwaway
 * testnet account that only ever pays the network fee, and a visitor never has to find test XLM.
 *
 * Testnet only. On a real network, a small server would do this job.
 */
const STORAGE_KEY = "grantis_courier_v1";
let ready: Promise<StellarSigner> | null = null;

function loadKeypair(): Keypair {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return Keypair.fromSecret(saved);
  } catch {
    // Fall through to a fresh account.
  }
  const fresh = Keypair.random();
  try {
    window.localStorage.setItem(STORAGE_KEY, fresh.secret());
  } catch {
    // It still works for this visit.
  }
  return fresh;
}

async function prepare(): Promise<StellarSigner> {
  const keypair = loadKeypair();
  const url = `https://horizon-testnet.stellar.org/accounts/${keypair.publicKey()}`;
  if ((await fetch(url)).status === 404) {
    const funded = await fetch(`https://friendbot.stellar.org/?addr=${keypair.publicKey()}`);
    if (!funded.ok) throw new Error("Couldn't get test XLM to pay the network fee. Try again shortly.");
  }
  return keypairSigner(keypair.secret());
}

export function courierSigner(): Promise<StellarSigner> {
  ready ??= prepare().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export async function deliverPayment(transfer: { message: `0x${string}`; attestation: `0x${string}` }) {
  return createCrossChainEscrowClient({ signer: await courierSigner() }).open(transfer);
}

export async function sendOverdueRefund(kind: "stellar" | "crosschain", orderKey: string) {
  const signer = await courierSigner();
  const client = kind === "stellar" ? createEscrowClient({ signer }) : createCrossChainEscrowClient({ signer });
  return client.refundExpired(orderKey);
}
