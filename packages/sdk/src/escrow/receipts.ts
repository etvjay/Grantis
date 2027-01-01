import {
  GRANTIS_RECEIPT_KEYS,
  RECEIPT_CONTEXT,
  receiptMessage,
  type EscrowReceiptFacts,
  type ReceiptKeys,
  type SignedEscrowReceipt,
} from "@grantis-stellar/protocol/escrow-receipt";
import { Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { SOURCE_CHAINS, type SourceChain } from "./circle.js";
import { CROSS_CHAIN_ESCROW_CONTRACT_ID, type CrossChainOrder } from "./crosschain.js";
import { SorobanContract, fromHex, toHex, type EscrowClientOptions } from "./soroban.js";
import { ESCROW_CONTRACT_ID, TESTNET_USDC_CONTRACT_ID, type EscrowOrder } from "./stellar.js";
import { orderCode } from "../studio/entry.js";
import type { StudioOrder } from "../studio/types.js";

export {
  GRANTIS_RECEIPT_KEYS,
  verifyEscrowReceipt,
  type EscrowReceiptFacts,
  type ReceiptCheck,
  type ReceiptKeys,
  type SignedEscrowReceipt,
} from "@grantis-stellar/protocol/escrow-receipt";

/** The public Grantis API on testnet. */
export const GRANTIS_API_URL =
  "https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech";

type AnyOrder = EscrowOrder | CrossChainOrder | StudioOrder;

/** Everything about an order that goes on its receipt. */
export function receiptFacts(order: AnyOrder, readAt = Math.floor(Date.now() / 1000)): EscrowReceiptFacts {
  if ("passId" in order) {
    return {
      receiptId: `order_${orderCode(order.id)}`,
      network: "stellar-testnet",
      contract: order.contract,
      paidFrom: order.payer.kind === "stellar" ? "stellar-testnet" : (order.payer.chainKey ?? "unknown"),
      buyer: order.holder.address,
      studio: order.studio,
      token: TESTNET_USDC_CONTRACT_ID,
      amount: String(order.paid),
      status: order.status,
      openedAt: order.openedAt,
      deadline: order.answerBy,
      resolvedAt: order.closedAt,
      readAt,
    };
  }
  const crossChain = "chain" in order;
  const source = crossChain
    ? (Object.keys(SOURCE_CHAINS) as SourceChain[]).find((c) => SOURCE_CHAINS[c] === order.chain)
    : "stellar-testnet";
  return {
    receiptId: `${crossChain ? "xesc" : "esc"}_${order.orderKey}`,
    network: "stellar-testnet",
    contract: crossChain ? CROSS_CHAIN_ESCROW_CONTRACT_ID : ESCROW_CONTRACT_ID,
    paidFrom: source ?? "unknown",
    buyer: crossChain ? order.buyer : order.beneficiary,
    studio: order.studio,
    token: crossChain ? TESTNET_USDC_CONTRACT_ID : order.token,
    amount: String(order.amount),
    status: order.status,
    openedAt: order.openedAt,
    deadline: order.deadline,
    resolvedAt: order.resolvedAt,
    readAt,
  };
}

/** True if a receipt says what the contract says now. When it was read doesn't matter. */
export function receiptMatchesOrder(
  receipt: SignedEscrowReceipt,
  order: AnyOrder,
): boolean {
  const now = receiptFacts(order, 0);
  return (Object.keys(now) as (keyof EscrowReceiptFacts)[]).every(
    (field) => field === "readAt" || receipt.facts[field] === now[field],
  );
}

/**
 * Asks Grantis to read an order from Stellar and sign what it sees. Check the result with
 * `verifyEscrowReceipt` before relying on it. Returns null if there is no such order.
 */
export async function getSignedReceipt(
  receiptId: string,
  options: { apiUrl?: string } = {},
): Promise<SignedEscrowReceipt | null> {
  const url = `${options.apiUrl ?? GRANTIS_API_URL}/v1/escrow-receipts/${encodeURIComponent(receiptId)}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Couldn't get a signed receipt (HTTP ${response.status}).`);
  return ((await response.json()) as { receipt: SignedEscrowReceipt }).receipt;
}

/** Checks both of a receipt's signatures on Stellar, with the ML-DSA function from Protocol 30. */
export const RECEIPT_CHECKER_CONTRACT_ID = "CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB";

/**
 * Has Stellar check a receipt's signatures itself, instead of trusting the code on this machine.
 * It's simulated, so it's free, needs no wallet and records nothing. Throws if Stellar doesn't
 * answer, so `false` always means a signature is wrong or the keys aren't Grantis's.
 */
export async function verifyReceiptOnStellar(
  receipt: SignedEscrowReceipt,
  options: Pick<EscrowClientOptions, "rpcUrl" | "networkPassphrase" | "contractId"> & { trusted?: ReceiptKeys } = {},
): Promise<boolean> {
  const { ed25519, mlDsa65, facts } = receipt;
  const parts = [ed25519.publicKey, ed25519.signature, mlDsa65.publicKey, mlDsa65.signature];
  const sizes = [32, 64, 1_952, 3_309];
  if (!parts.every((hex, i) => hex.length === sizes[i] * 2 && /^[0-9a-f]*$/i.test(hex))) return false;

  // The Stellar SDK's types ask for Node's Buffer, which browsers don't have, but it takes any bytes.
  const bytes = (value: Uint8Array) => xdr.ScVal.scvBytes(value as unknown as Buffer);
  const contract = new SorobanContract(options, RECEIPT_CHECKER_CONTRACT_ID, {});
  let record;
  try {
    record = (await contract.read(
      "verify_and_record",
      nativeToScVal(Keypair.random().publicKey(), { type: "address" }),
      // The contract refuses to check the same name twice, so never use one somebody could have recorded.
      nativeToScVal(`check-${Keypair.random().publicKey()}`, { type: "string" }),
      nativeToScVal(1, { type: "u32" }),
      bytes(receiptMessage(facts)),
      bytes(RECEIPT_CONTEXT),
      ...parts.map((hex) => bytes(fromHex(hex))),
    )) as { ed25519_pubkey: Uint8Array; ml_dsa_65_pubkey_sha256: Uint8Array };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Error(Crypto")) return false;
    throw error;
  }
  // The contract says the signatures are good, not whose they are. That part is ours to check.
  const trusted = options.trusted ?? GRANTIS_RECEIPT_KEYS;
  return (
    toHex(record.ed25519_pubkey) === trusted.ed25519PublicKey &&
    toHex(record.ml_dsa_65_pubkey_sha256) === trusted.mlDsa65PublicKeySha256
  );
}
