import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OrderStore, PgOrderStore } from "@paid-to-granted/api";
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

async function tickOnce() {
  if (!cursor && startLedger === undefined) {
    const latest = await fetchStellarLatestLedger({ rpcUrl: stellarRpcUrl });
    startLedger = Math.max(1, latest - 100);
  }

  // 1. Poll CctpForwarder mint_and_forward events and match confirming orders
  let matchedCount = 0;
  const evRes = await pollStellarForwardEvents({
    rpcUrl: stellarRpcUrl,
    networkPassphrase,
    cctpForwarderContractId,
    startLedger,
    cursor,
    limit: 50,
  });
  if (evRes.cursor) {
    cursor = evRes.cursor;
    if (usePostgres) {
      await store.saveCursor(CURSOR_NAME, cursor, evRes.latestLedger);
    }
  }

  if (evRes.events.length > 0 && !usePostgres) {
    const candidates = (store as OrderStore).listOrders({ paymentStatus: "confirming" });
    for (const ev of evRes.events) {
      const target = candidates.find((o) => o.invoiceMuxedM === ev.forwardRecipientMuxed);
      if (!target) continue;
      const outcome = reconcileStellarSettlement({
        store: store as OrderStore,
        orderId: target.id,
        expectedUsdcSacId: usdcSacId,
        event: ev,
      });
      if (outcome.matched) matchedCount += 1;
    }
  }

  // 2. Poll Circle Iris for confirming burns and Fuji getPass for pending grants
  const summary = usePostgres
    ? { irisChecked: 0, irisMatched: 0, irisReview: 0, grantsChecked: 0, grantsConfirmed: 0 }
    : await runWorkerTick({
        store: store as OrderStore,
        irisHost,
        cctpForwarderC: cctpForwarderContractId,
        fujiRpcUrl,
        fujiPassContractAddress,
      });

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
