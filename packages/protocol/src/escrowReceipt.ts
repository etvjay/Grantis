/**
 * Signed receipts for escrow orders.
 *
 * Grantis reads an order from its contract on Stellar and signs what it saw, twice: with Ed25519,
 * the usual method, and with ML-DSA-65 (FIPS 204), which is designed to resist quantum computers.
 * A receipt counts only if both signatures check out and both keys are the ones Grantis publishes.
 *
 * What this covers: the receipt. The payment and the pass are ordinary Stellar transactions, with
 * Stellar's ordinary signatures.
 */
import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import type { HybridSigningKeyPair } from "./pqc.js";

const DOMAIN = "grantis:escrow-receipt:v1";
/** Keeps an ML-DSA signature on a receipt from meaning anything elsewhere. */
export const RECEIPT_CONTEXT = utf8ToBytes("grantis/escrow-receipt/v1");

/** What the contract said about an order at `readAt`. */
export interface EscrowReceiptFacts {
  /** order_… for a studio's orders. esc_… and xesc_… for the plain escrows, from Stellar and from other chains. */
  receiptId: string;
  network: "stellar-testnet";
  /** The contract that holds, or held, the money. */
  contract: string;
  /** "stellar-testnet", or the chain the buyer paid from. */
  paidFrom: string;
  buyer: string;
  studio: string;
  /** Stellar contract of the money. The escrow takes any token, so check it's the one you expect. */
  token: string;
  /** Seven decimals, written as a whole number: 10 USDC is "100000000". */
  amount: string;
  status: "held" | "approved" | "refunded";
  /** Unix seconds. */
  openedAt: number;
  deadline: number;
  /** 0 while the order is still held. */
  resolvedAt: number;
  /** When Grantis read these facts from Stellar. A held order can change after this. */
  readAt: number;
}

export interface SignedEscrowReceipt {
  version: 1;
  facts: EscrowReceiptFacts;
  ed25519: { publicKey: string; signature: string };
  mlDsa65: { publicKey: string; signature: string };
}

/** Which keys to trust. The ML-DSA-65 key is 1,952 bytes, so it is named by its SHA-256. */
export interface ReceiptKeys {
  ed25519PublicKey: string;
  mlDsa65PublicKeySha256: string;
}

/** The keys that sign receipts for the public Grantis testnet deployment. */
export const GRANTIS_RECEIPT_KEYS: ReceiptKeys = {
  ed25519PublicKey: "d3f9a09d603a00aa4ce92ab143291bca10f11a9436a9f8e1c934b9886e38d33a",
  mlDsa65PublicKeySha256: "010907efc27f1290c06a730b46b3f85abae1d9690868aed6d62b4d55c22341d7",
};

export interface ReceiptCheck {
  valid: boolean;
  /** Each is true only if the signature is good and the key is the expected one. */
  ed25519: boolean;
  mlDsa65: boolean;
}

/** The exact bytes that get signed. The order of the fields is part of the format. */
export function receiptMessage(f: EscrowReceiptFacts): Uint8Array {
  return utf8ToBytes(
    JSON.stringify([
      DOMAIN,
      f.receiptId,
      f.network,
      f.contract,
      f.paidFrom,
      f.buyer,
      f.studio,
      f.token,
      f.amount,
      f.status,
      f.openedAt,
      f.deadline,
      f.resolvedAt,
      f.readAt,
    ]),
  );
}

export function signEscrowReceipt(
  facts: EscrowReceiptFacts,
  keys: HybridSigningKeyPair,
): SignedEscrowReceipt {
  const msg = receiptMessage(facts);
  return {
    version: 1,
    facts,
    ed25519: {
      publicKey: keys.ed25519PublicKeyHex,
      signature: bytesToHex(ed25519.sign(msg, hexToBytes(keys.ed25519SecretKeyHex))),
    },
    mlDsa65: {
      publicKey: keys.mlDsa65PublicKeyHex,
      signature: bytesToHex(
        ml_dsa65.sign(msg, hexToBytes(keys.mlDsa65SecretKeyHex), { context: RECEIPT_CONTEXT }),
      ),
    },
  };
}

const passes = (check: () => boolean) => {
  try {
    return check();
  } catch {
    return false; // Malformed input is a failed check, never an exception.
  }
};

export const receiptKeysOf = (keys: HybridSigningKeyPair): ReceiptKeys => ({
  ed25519PublicKey: keys.ed25519PublicKeyHex,
  mlDsa65PublicKeySha256: bytesToHex(sha256(hexToBytes(keys.mlDsa65PublicKeyHex))),
});

/**
 * Checks a receipt without contacting anyone. It proves Grantis signed these facts, not that they
 * are still current: to know that, read the order from Stellar and compare.
 */
export function verifyEscrowReceipt(
  receipt: SignedEscrowReceipt,
  trusted: ReceiptKeys = GRANTIS_RECEIPT_KEYS,
): ReceiptCheck {
  const ed = passes(
    () =>
      receipt.version === 1 &&
      receipt.ed25519.publicKey === trusted.ed25519PublicKey &&
      ed25519.verify(
        hexToBytes(receipt.ed25519.signature),
        receiptMessage(receipt.facts),
        hexToBytes(receipt.ed25519.publicKey),
      ),
  );
  const ml = passes(() => {
    const key = hexToBytes(receipt.mlDsa65.publicKey);
    return (
      receipt.version === 1 &&
      bytesToHex(sha256(key)) === trusted.mlDsa65PublicKeySha256 &&
      ml_dsa65.verify(hexToBytes(receipt.mlDsa65.signature), receiptMessage(receipt.facts), key, {
        context: RECEIPT_CONTEXT,
      })
    );
  });
  return { valid: ed && ml, ed25519: ed, mlDsa65: ml };
}
