import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OrderStore, PgOrderStore, readLiveOrderGrant } from "@paid-to-granted/api";
import { computeSettlementRef } from "@paid-to-granted/protocol";
import { pollIrisForFujiBurn } from "./circleIris.js";
import { runWorkerTick } from "./runner.js";
import { fetchStellarLatestLedger, pollStellarForwardEvents } from "./stellarRpcPoller.js";
import { reconcileStellarSettlement } from "./stellarSettlement.js";

const CURSOR_NAME = "stellar_cctp_forward_events";

const netConfigPath =
  process.env.NETWORK_CONFIG_PATH ??
  resolve(import.meta.dirname, "../../../config/networks/testnet.json");
const raw = JSON.parse(readFileSync(netConfigPath, "utf8"));

const databaseUrl = process.env.DATABASE_URL?.trim();
const dbPath = process.env.SQLITE_DB_PATH ?? resolve(import.meta.dirname, "../../api/data.sqlite");
const store = databaseUrl ? new PgOrderStore(databaseUrl) : new OrderStore(dbPath);
const usePostgres = store instanceof PgOrderStore;

const stellarRpcUrl = process.env.STELLAR_RPC_URL ?? raw.stellar.rpcUrl;
const networkPassphrase = raw.stellar.networkPassphrase;
const cctpForwarderContractId = raw.stellar.cctp.cctpForwarder;
const usdcSacId = raw.stellar.nativeUsdc.sacContractId;
const irisHost = process.env.CIRCLE_IRIS_HOST ?? raw.circle.irisHost;
const fujiRpcUrl = process.env.FUJI_RPC_URL ?? raw.avalanche.rpcUrl;
const fujiPassContractAddress =
  process.env.FUJI_PASS_CONTRACT_ADDRESS ?? raw.application.avalanche.passContractAddress;
const intervalMs = Number(process.env.WORKER_INTERVAL_MS ?? 5000);

let cursor: string | undefined = process.env.STELLAR_EVENT_CURSOR || undefined;
let startLedger: number | undefined = process.env.STELLAR_START_LEDGER
  ? Number(process.env.STELLAR_START_LEDGER)
  : undefined;
let stopping = false;

process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});

async function loadInitialCursor() {
  if (!usePostgres || cursor) return;
  const saved = await store.getCursor(CURSOR_NAME);
  if (saved?.cursorVal) {
    cursor = saved.cursorVal;
    console.log(`resumed durable cursor ${CURSOR_NAME}=${cursor}`);
  } else if (saved?.ledgerSeq) {
    startLedger = saved.ledgerSeq;
    console.log(`resumed durable ledger ${CURSOR_NAME}=${startLedger}`);
  }
}

async function runPostgresReconciliation(
  pg: PgOrderStore,
  events: Awaited<ReturnType<typeof pollStellarForwardEvents>>["events"]
) {
  let stellarMatched = 0;
  let irisChecked = 0;
  let irisMatched = 0;
  let irisReview = 0;
  let grantsChecked = 0;
  let grantsConfirmed = 0;

  const confirmingOrders = await pg.listOrders({ paymentStatus: "confirming" });
  const processedOrderIds = new Set<string>();

  // 1. Match live CctpForwarder events against confirming orders (at most once per order per batch)
  for (const ev of events) {
    const order = confirmingOrders.find(
      (o) => !processedOrderIds.has(o.id) && o.invoiceMuxedM === ev.forwardRecipientMuxed
    );
    if (!order) continue;

    if (ev.tokenContractId !== usdcSacId) {
      await pg.updateOrder(order.id, {
        paymentStatus: "in_review",
        paymentReviewReason: `wrong_token:${ev.tokenContractId}`,
      });
      processedOrderIds.add(order.id);
      continue;
    }
    const expectedUnits = BigInt(order.netDueStellarUnits);
    if (ev.amountUnits !== expectedUnits) {
      await pg.updateOrder(order.id, {
        paymentStatus: "in_review",
        paymentReviewReason: ev.amountUnits < expectedUnits ? "underpaid" : "overpaid",
        stellarSettledAmount: ev.amountUnits.toString(),
      });
      processedOrderIds.add(order.id);
      continue;
    }
    if (ev.ledgerClosedAt) {
      const closedMs = Date.parse(ev.ledgerClosedAt);
      const expiresMs = Date.parse(order.expiresAt);
      if (!Number.isNaN(closedMs) && !Number.isNaN(expiresMs) && closedMs > expiresMs) {
        await pg.updateOrder(order.id, {
          paymentStatus: "in_review",
          paymentReviewReason: "late_settlement",
        });
        processedOrderIds.add(order.id);
        continue;
      }
    }
    if (ev.sacTransfer) {
      if (
        ev.sacTransfer.fromContractId !== cctpForwarderContractId ||
        ev.sacTransfer.toAccountG !== order.payoutAccountG ||
        ev.sacTransfer.toMuxedId !== order.invoiceTag ||
        ev.sacTransfer.amountUnits !== expectedUnits
      ) {
        await pg.updateOrder(order.id, {
          paymentStatus: "in_review",
          paymentReviewReason: "sac_transfer_mismatch",
        });
        processedOrderIds.add(order.id);
        continue;
      }
    }

    const normalizedTxHash = (
      ev.txHashHex.startsWith("0x") ? ev.txHashHex : `0x${ev.txHashHex}`
    ) as `0x${string}`;
    const settlementRef = computeSettlementRef({
      networkPassphrase: ev.networkPassphrase,
      ledgerSequence: ev.ledgerSequence,
      txHashHex: normalizedTxHash,
      eventIndex: ev.eventIndex,
    });
    await pg.updateOrder(order.id, {
      paymentStatus: "paid",
      ...(order.grantStatus === "not_ready" ? { grantStatus: "awaiting_approval" } : {}),
      stellarForwardTxHash: ev.txHashHex,
      stellarLedgerSeq: ev.ledgerSequence,
      stellarEventIndex: ev.eventIndex,
      stellarSettledAmount: ev.amountUnits.toString(),
      settlementRef,
      paymentReviewReason: null,
    });
    processedOrderIds.add(order.id);
    stellarMatched += 1;
  }

  // 2. Poll Circle Iris V2 for remaining confirming burns (isolated try/catch per order)
  for (const order of confirmingOrders) {
    if (processedOrderIds.has(order.id) || !order.fujiBurnTxHash) continue;
    irisChecked += 1;
    try {
      const iris = await pollIrisForFujiBurn({
        irisHost,
        burnTxHash: order.fujiBurnTxHash,
        expectedCctpForwarderC: cctpForwarderContractId,
        expectedEvmAmountUnits: BigInt(order.netDueEvmUnits),
        expectedInvoiceMuxedM: order.invoiceMuxedM,
      });
      if (iris.state === "complete") {
        irisMatched += 1;
        await pg.updateOrder(order.id, {
          cctpNonce: iris.nonce,
          cctpMessageHex: iris.messageHex,
          cctpAttestationHex: iris.attestationHex,
        });
      } else if (iris.state === "review") {
        irisReview += 1;
        await pg.updateOrder(order.id, {
          paymentStatus: "in_review",
          paymentReviewReason: iris.reason,
        });
      }
    } catch (err) {
      console.error(`iris poll failed for ${order.id}:`, err instanceof Error ? err.message : err);
    }
  }

  // 3. Verify THIS exact order's grant via PaidGrantedPass.getOrderGrant(orderKey)
  //    (prevents false positives when a repeat buyer already holds an active pass).
  const [submitted, pending] = await Promise.all([
    pg.listOrders({ grantStatus: "approval_submitted" }),
    pg.listOrders({ grantStatus: "delivery_pending" }),
  ]);
  for (const order of [...submitted, ...pending]) {
    grantsChecked += 1;
    try {
      const grant = await readLiveOrderGrant({
        rpcUrl: fujiRpcUrl,
        passContractAddress: fujiPassContractAddress,
        orderKey: order.orderKey,
      });
      if (
        grant.exists &&
        grant.beneficiary.toLowerCase() === order.buyerFujiWallet.toLowerCase()
      ) {
        grantsConfirmed += 1;
        await pg.updateOrder(order.id, {
          grantStatus: "granted",
          passGrantedAt:
            grant.grantedAtUnix > 0 ? new Date(grant.grantedAtUnix * 1000).toISOString() : null,
          passExpiresAt: grant.expiresAt,
        });
      }
    } catch {
      // Never mark failed or false on transient RPC error
    }
  }

  return { stellarMatched, irisChecked, irisMatched, irisReview, grantsChecked, grantsConfirmed };
}

async function tickOnce() {
  if (!cursor && startLedger === undefined) {
    const latest = await fetchStellarLatestLedger({ rpcUrl: stellarRpcUrl });
    startLedger = Math.max(1, latest - 100);
  }

  const evRes = await pollStellarForwardEvents({
    rpcUrl: stellarRpcUrl,
    networkPassphrase,
    cctpForwarderContractId,
    startLedger,
    cursor,
    limit: 50,
  });

  let matchedCount = 0;
  let summary;

  if (usePostgres) {
    const pgSummary = await runPostgresReconciliation(store, evRes.events);
    matchedCount = pgSummary.stellarMatched;
    summary = pgSummary;
  } else {
    if (evRes.events.length > 0) {
      const candidates = (store as OrderStore).listOrders({ paymentStatus: "confirming" });
      const matchedIds = new Set<string>();
      for (const ev of evRes.events) {
        const target = candidates.find(
          (o) => !matchedIds.has(o.id) && o.invoiceMuxedM === ev.forwardRecipientMuxed
        );
        if (!target) continue;
        const outcome = reconcileStellarSettlement({
          store: store as OrderStore,
          orderId: target.id,
          expectedUsdcSacId: usdcSacId,
          event: ev,
        });
        matchedIds.add(target.id);
        if (outcome.matched) matchedCount += 1;
      }
    }
    summary = await runWorkerTick({
      store: store as OrderStore,
      irisHost,
      cctpForwarderC: cctpForwarderContractId,
      fujiRpcUrl,
      fujiPassContractAddress,
    });
  }

  // Persist cursor ONLY AFTER reconciliation succeeds so crashes never skip events.
  if (evRes.cursor) {
    cursor = evRes.cursor;
    if (usePostgres) {
      await store.saveCursor(CURSOR_NAME, cursor, evRes.latestLedger);
    }
  }

  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      backend: usePostgres ? "postgres" : "sqlite",
      latestLedger: evRes.latestLedger,
      stellarEvents: evRes.events.length,
      stellarMatched: matchedCount,
      cursorSaved: Boolean(usePostgres && evRes.cursor),
      ...summary,
    })
  );
}

async function main() {
  await loadInitialCursor();
  console.log(
    `paid-to-granted worker daemon starting (backend=${usePostgres ? "postgres" : "sqlite"}, interval=${intervalMs}ms, stellar=${stellarRpcUrl}, fujiPass=${fujiPassContractAddress ?? "unset"})`
  );
  while (!stopping) {
    try {
      await tickOnce();
    } catch (err) {
      console.error("worker tick error:", err instanceof Error ? err.message : err);
    }
    if (process.env.WORKER_ONCE === "1") break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  await store.close();
}

main();
