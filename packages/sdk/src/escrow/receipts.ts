import {
  type EscrowReceiptFacts,
  type SignedEscrowReceipt,
} from "@grantis-stellar/protocol/escrow-receipt";
import { SOURCE_CHAINS, type SourceChain } from "./circle.js";
import { CROSS_CHAIN_ESCROW_CONTRACT_ID, type CrossChainOrder } from "./crosschain.js";
import { ESCROW_CONTRACT_ID, TESTNET_USDC_CONTRACT_ID, type EscrowOrder } from "./stellar.js";
import { STUDIO_CONTRACT_ID } from "../studio/address.js";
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
      contract: STUDIO_CONTRACT_ID,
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
