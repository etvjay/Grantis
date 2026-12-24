import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OrderStore } from "@paid-to-granted/api";
import { runWorkerTick } from "./runner.js";
import { fetchStellarLatestLedger, pollStellarForwardEvents } from "./stellarRpcPoller.js";
import { reconcileStellarSettlement } from "./stellarSettlement.js";

const netConfigPath =
  process.env.NETWORK_CONFIG_PATH ??
  resolve(import.meta.dirname, "../../../config/networks/testnet.json");
const raw = JSON.parse(readFileSync(netConfigPath, "utf8"));

const dbPath = process.env.SQLITE_DB_PATH ?? resolve(import.meta.dirname, "../../api/data.sqlite");
const store = new OrderStore(dbPath);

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
  if (evRes.cursor) cursor = evRes.cursor;

  if (evRes.events.length > 0) {
    const candidates = store.listOrders({ paymentStatus: "confirming" });
    for (const ev of evRes.events) {
      const target = candidates.find((o) => o.invoiceMuxedM === ev.forwardRecipientMuxed);
      if (!target) continue;
      const outcome = reconcileStellarSettlement({
        store,
        orderId: target.id,
        expectedUsdcSacId: usdcSacId,
        event: ev,
      });
      if (outcome.matched) matchedCount += 1;
    }
  }

  // 2. Poll Circle Iris for confirming burns and Fuji getPass for pending grants
  const summary = await runWorkerTick({
    store,
    irisHost,
    cctpForwarderC: cctpForwarderContractId,
    fujiRpcUrl,
    fujiPassContractAddress,
  });

  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      latestLedger: evRes.latestLedger,
      stellarEvents: evRes.events.length,
      stellarMatched: matchedCount,
      ...summary,
    })
  );
}

async function main() {
  console.log(
    `paid-to-granted worker daemon starting (interval=${intervalMs}ms, stellar=${stellarRpcUrl}, fujiPass=${fujiPassContractAddress ?? "unset"})`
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
  store.close();
}

main();
