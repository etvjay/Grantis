import { computeSettlementRef } from "@paid-to-granted/protocol";
import type { OrderRecord, OrderStore } from "@paid-to-granted/api";

/**
 * Shape of CctpForwarder `mint_and_forward` contract event on Stellar,
 * optionally enriched with the paired USDC SAC `transfer` event in the same tx
 * per RESOURCE.md Section 3 step 5.
 */
export interface StellarForwardEvent {
  networkPassphrase: string;
  txHashHex: string;
  ledgerSequence: number;
  ledgerClosedAt?: string;
  eventIndex: number;
  forwardRecipientMuxed: string;
  tokenContractId: string;
  amountUnits: bigint;
  /** Optional SAC transfer cross-check fields from the same transaction */
  sacTransfer?: {
    fromContractId: string;
    toAccountG: string;
    toMuxedId: string;
    amountUnits: bigint;
  };
}

export type SettlementMatchOutcome =
  | { matched: true; order: OrderRecord; settlementRef: `0x${string}` }
  | { matched: false; order: OrderRecord; reason: string };

export function reconcileStellarSettlement(params: {
  store: OrderStore;
  orderId: string;
  expectedUsdcSacId: string;
  expectedCctpForwarderId?: string;
  event: StellarForwardEvent;
}): SettlementMatchOutcome {
  const order = params.store.getOrderById(params.orderId);
  if (!order) {
    throw new Error(`Order not found: ${params.orderId}`);
  }

  const markReview = (reason: string): SettlementMatchOutcome => {
    const updated = params.store.updateOrder(order.id, {
      paymentStatus: "in_review",
      stellarForwardTxHash: params.event.txHashHex,
      stellarLedgerSeq: params.event.ledgerSequence,
      stellarEventIndex: params.event.eventIndex,
      stellarSettledAmount: params.event.amountUnits.toString(),
      paymentReviewReason: reason,
    })!;
    return { matched: false, order: updated, reason };
  };

  if (params.event.tokenContractId !== params.expectedUsdcSacId) {
    return markReview(`wrong_token:${params.event.tokenContractId}`);
  }

  if (params.event.forwardRecipientMuxed !== order.invoiceMuxedM) {
    return markReview("wrong_forward_recipient");
  }

  const expectedUnits = BigInt(order.netDueStellarUnits);
  if (params.event.amountUnits !== expectedUnits) {
    const kind = params.event.amountUnits < expectedUnits ? "underpaid" : "overpaid";
    return markReview(`${kind}:expected_${expectedUnits}_got_${params.event.amountUnits}`);
  }

  // RESOURCE.md Section 3 step 5: verify paired SAC transfer event when supplied.
  if (params.event.sacTransfer) {
    const sac = params.event.sacTransfer;
    if (
      params.expectedCctpForwarderId &&
      sac.fromContractId !== params.expectedCctpForwarderId
    ) {
      return markReview(`sac_wrong_sender:${sac.fromContractId}`);
    }
    if (sac.toAccountG !== order.payoutAccountG) {
      return markReview(`sac_wrong_recipient:${sac.toAccountG}`);
    }
    if (sac.toMuxedId !== order.invoiceTag) {
      return markReview(`sac_muxed_id_mismatch:expected_${order.invoiceTag}_got_${sac.toMuxedId}`);
    }
    if (sac.amountUnits !== expectedUnits) {
      return markReview(`sac_amount_mismatch:expected_${expectedUnits}_got_${sac.amountUnits}`);
    }
  }

  // Enforce order deadline against Stellar ledger close time (not wall-clock discovery time).
  if (params.event.ledgerClosedAt) {
    const closedMs = Date.parse(params.event.ledgerClosedAt);
    const expiresMs = Date.parse(order.expiresAt);
    if (!Number.isNaN(closedMs) && !Number.isNaN(expiresMs) && closedMs > expiresMs) {
      return markReview("late_settlement");
    }
  }

  const settlementRef = computeSettlementRef({
    networkPassphrase: params.event.networkPassphrase,
    ledgerSequence: params.event.ledgerSequence,
    txHashHex: params.event.txHashHex.startsWith("0x")
      ? (params.event.txHashHex as `0x${string}`)
      : (`0x${params.event.txHashHex}` as `0x${string}`),
    eventIndex: params.event.eventIndex,
  });

  // Exact match: advance Track 1 to paid and unlock Track 2 to awaiting_approval.
  const updated = params.store.updateOrder(order.id, {
    paymentStatus: "paid",
    grantStatus: order.grantStatus === "not_ready" ? "awaiting_approval" : order.grantStatus,
    stellarForwardTxHash: params.event.txHashHex,
    stellarLedgerSeq: params.event.ledgerSequence,
    stellarEventIndex: params.event.eventIndex,
    stellarSettledAmount: params.event.amountUnits.toString(),
    settlementRef,
    paymentReviewReason: null,
  })!;

  return { matched: true, order: updated, settlementRef };
}

export function recordFujiGrantConfirmed(params: {
  store: OrderStore;
  orderId: string;
  fujiGrantTxHash: string;
  fujiGrantBlock: number;
  grantedAtIso: string;
  expiresAtIso: string;
  axelarCommandId?: string;
}): OrderRecord {
  const updated = params.store.updateOrder(params.orderId, {
    grantStatus: "granted",
    fujiGrantTxHash: params.fujiGrantTxHash,
    fujiGrantBlock: params.fujiGrantBlock,
    passGrantedAt: params.grantedAtIso,
    passExpiresAt: params.expiresAtIso,
    axelarCommandId: params.axelarCommandId ?? null,
  });
  if (!updated) throw new Error(`Order not found: ${params.orderId}`);
  return updated;
}
