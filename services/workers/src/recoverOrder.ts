import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OrderStore, PgOrderStore, readLiveFujiAccess } from "@paid-to-granted/api";
import { pollIrisForFujiBurn } from "./circleIris.js";

const orderId = process.argv[2];
if (!orderId) {
  console.error("Usage: pnpm recover:order <order_id>");
  process.exit(1);
}

const netConfigPath =
  process.env.NETWORK_CONFIG_PATH ??
  resolve(import.meta.dirname, "../../../config/networks/testnet.json");
const raw = JSON.parse(readFileSync(netConfigPath, "utf8"));

const databaseUrl = process.env.DATABASE_URL?.trim();
const dbPath = process.env.SQLITE_DB_PATH ?? resolve(import.meta.dirname, "../../api/data.sqlite");
const store = databaseUrl ? new PgOrderStore(databaseUrl) : new OrderStore(dbPath);
const irisHost = process.env.CIRCLE_IRIS_HOST ?? raw.circle.irisHost;
const cctpForwarderC = raw.stellar.cctp.cctpForwarder;
const fujiRpcUrl = process.env.FUJI_RPC_URL ?? raw.avalanche.rpcUrl;
const fujiPassContractAddress =
  process.env.FUJI_PASS_CONTRACT_ADDRESS ?? raw.application.avalanche.passContractAddress;

async function main() {
  const order = await store.getOrderById(orderId);
  if (!order) {
    console.error(`order_not_found: ${orderId}`);
    process.exit(2);
  }

  console.log(
    JSON.stringify(
      {
        stage: "snapshot",
        orderId: order.id,
        merchantHandle: order.merchantHandle,
        buyerFujiWallet: order.buyerFujiWallet,
        paymentStatus: order.paymentStatus,
        grantStatus: order.grantStatus,
        invoiceMuxedM: order.invoiceMuxedM,
        fujiBurnTxHash: order.fujiBurnTxHash,
        stellarForwardTxHash: order.stellarForwardTxHash,
        stellarApprovalTxHash: order.stellarApprovalTxHash,
      },
      null,
      2
    )
  );

  // 1. Re-check Circle Iris attestation for the ORIGINAL burn hash (never burns again).
  if (order.fujiBurnTxHash) {
    const iris = await pollIrisForFujiBurn({
      irisHost,
      burnTxHash: order.fujiBurnTxHash,
      expectedCctpForwarderC: cctpForwarderC,
      expectedEvmAmountUnits: BigInt(order.netDueEvmUnits),
      expectedInvoiceMuxedM: order.invoiceMuxedM,
    });
    console.log(JSON.stringify({ stage: "iris_check", state: iris.state, reason: "reason" in iris ? iris.reason : undefined }));
  }

  // 2. Re-check live Fuji pass directly (never guesses).
  const access = await readLiveFujiAccess({
    rpcUrl: fujiRpcUrl,
    passContractAddress: fujiPassContractAddress,
    wallet: order.buyerFujiWallet,
  });
  console.log(JSON.stringify({ stage: "fuji_access", ...access }));

  if (access.active && order.grantStatus !== "granted") {
    await store.updateOrder(order.id, {
      grantStatus: "granted",
      passExpiresAt: access.expiresAt,
    });
    console.log(JSON.stringify({ stage: "recovered", newGrantStatus: "granted", passExpiresAt: access.expiresAt }));
  }

  await store.close();
}

main().catch((err) => {
  console.error("recovery error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
