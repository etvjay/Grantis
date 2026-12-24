import { readLiveFujiAccess, type OrderStore } from "@paid-to-granted/api";
import { pollIrisForFujiBurn } from "./circleIris.js";

export interface WorkerTickConfig {
  store: OrderStore;
  irisHost: string;
  cctpForwarderC: string;
  fujiRpcUrl: string;
  fujiPassContractAddress: string | null;
  fetchImpl?: typeof fetch;
}

export interface WorkerTickSummary {
  irisChecked: number;
  irisAttested: number;
  irisReview: number;
  grantChecked: number;
  grantConfirmed: number;
  grantErrors: number;
}

/**
 * Runs one idempotent reconciliation pass:
 * 1. Polls Circle Iris for `confirming` orders that have a Fuji burn tx but no attestation yet.
 * 2. Checks live Fuji `PaidGrantedPass.getPass(wallet)` for `approval_submitted` / `delivery_pending` orders.
 *    Transient RPC errors leave the order retryable without marking it failed or inactive.
 */
export async function runWorkerTick(config: WorkerTickConfig): Promise<WorkerTickSummary> {
  const summary: WorkerTickSummary = {
    irisChecked: 0,
    irisAttested: 0,
    irisReview: 0,
    grantChecked: 0,
    grantConfirmed: 0,
    grantErrors: 0,
  };

  // Track 1: Fuji burn -> Circle Iris attestation
  const confirming = config.store.listOrders({ paymentStatus: "confirming" });
  for (const order of confirming) {
    if (!order.fujiBurnTxHash || order.cctpMessageHex) continue;
    summary.irisChecked += 1;
    try {
      const res = await pollIrisForFujiBurn({
        irisHost: config.irisHost,
        burnTxHash: order.fujiBurnTxHash,
        expectedCctpForwarderC: config.cctpForwarderC,
        expectedEvmAmountUnits: BigInt(order.netDueEvmUnits),
        expectedInvoiceMuxedM: order.invoiceMuxedM,
        fetchImpl: config.fetchImpl,
      });

      if (res.state === "complete") {
        config.store.updateOrder(order.id, {
          cctpNonce: res.nonce,
          cctpMessageHex: res.messageHex,
          cctpAttestationHex: res.attestationHex,
        });
        summary.irisAttested += 1;
      } else if (res.state === "review") {
        config.store.updateOrder(order.id, {
          paymentStatus: "in_review",
          paymentReviewReason: res.reason,
        });
        summary.irisReview += 1;
      }
    } catch {
      // Transient Iris failure; keep order in `confirming` for the next tick.
    }
  }

  // Track 2: Stellar approval submitted -> Avalanche Fuji pass confirmed
  const awaitingDelivery = [
    ...config.store.listOrders({ grantStatus: "approval_submitted" }),
    ...config.store.listOrders({ grantStatus: "delivery_pending" }),
  ];
  for (const order of awaitingDelivery) {
    summary.grantChecked += 1;
    try {
      const access = await readLiveFujiAccess({
        rpcUrl: config.fujiRpcUrl,
        passContractAddress: config.fujiPassContractAddress,
        wallet: order.buyerFujiWallet,
        fetchImpl: config.fetchImpl,
      });
      if (access.active) {
        config.store.updateOrder(order.id, {
          grantStatus: "granted",
          fujiGrantBlock: access.checkedBlock,
          passExpiresAt: access.expiresAt,
        });
        summary.grantConfirmed += 1;
      } else if (order.grantStatus === "approval_submitted") {
        config.store.updateOrder(order.id, {
          grantStatus: "delivery_pending",
        });
      }
    } catch {
      summary.grantErrors += 1;
    }
  }

  return summary;
}
