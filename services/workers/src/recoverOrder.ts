import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OrderStore, PgOrderStore, readLiveFujiAccess, readLiveOrderGrant } from "@paid-to-granted/api";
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

  // 2. Re-check THIS exact order's grant via getOrderGrant(orderKey) + live wallet access.
  const [grant, access] = await Promise.all([
    readLiveOrderGrant({
      rpcUrl: fujiRpcUrl,
      passContractAddress: fujiPassContractAddress,
      orderKey: order.orderKey,
    }),
    readLiveFujiAccess({
      rpcUrl: fujiRpcUrl,
      passContractAddress: fujiPassContractAddress,
      wallet: order.buyerFujiWallet,
    }),
  ]);
  console.log(JSON.stringify({ stage: "fuji_order_grant", ...grant }));
  console.log(JSON.stringify({ stage: "fuji_access", ...access }));

  if (
    grant.exists &&
    grant.beneficiary.toLowerCase() === order.buyerFujiWallet.toLowerCase() &&
    order.grantStatus !== "granted"
  ) {
    await store.updateOrder(order.id, {
      grantStatus: "granted",
      passGrantedAt:
        grant.grantedAtUnix > 0 ? new Date(grant.grantedAtUnix * 1000).toISOString() : null,
      passExpiresAt: grant.expiresAt,
    });
    console.log(JSON.stringify({ stage: "recovered", newGrantStatus: "granted", passExpiresAt: grant.expiresAt }));
  }

  await store.close();
}

main().catch((err) => {
  console.error("recovery error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
