import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createApiServer, type AnyOrderStore, type ApiConfig } from "./app.js";
import { PgOrderStore } from "./pgStore.js";
import { OrderStore } from "./store.js";

const netConfigPath =
  process.env.NETWORK_CONFIG_PATH ??
  resolve(import.meta.dirname, "../../../config/networks/testnet.json");
const raw = JSON.parse(readFileSync(netConfigPath, "utf8"));

const config: ApiConfig = {
  fujiRpcUrl: process.env.FUJI_RPC_URL ?? raw.avalanche.rpcUrl,
  fujiUsdcAddress: raw.avalanche.nativeUsdc.address,
  fujiPassContractAddress:
    process.env.FUJI_PASS_CONTRACT_ADDRESS ?? raw.application.avalanche.passContractAddress,
  fujiExplorerUrl: raw.avalanche.explorerUrl,
  stellarSourceChain: raw.stellar.axelar.axelarId,
  avalancheDestChain: raw.avalanche.axelar.axelarId,
  stellarRouterContractId:
    process.env.STELLAR_ROUTER_CONTRACT_ID ?? raw.application.stellar.routerContractId,
  stellarCctpForwarderId: raw.stellar.cctp.cctpForwarder,
  stellarPayoutAccountG:
    process.env.STELLAR_PAYOUT_ACCOUNT_G ??
    raw.application.stellar.payoutAccountId ??
    raw.stellar.nativeUsdc.issuer,
  stellarExplorerUrl: raw.stellar.explorerUrl,
  merchantHandle: raw.application.merchantHandle,
  offerId: raw.application.offerId,
  netDueEvmUnits: BigInt(raw.application.netDue.evmUnits),
  netDueStellarUnits: BigInt(raw.application.netDue.stellarUnits),
  orderTtlSeconds: Number(process.env.ORDER_TTL_SECONDS ?? 1800),
};

const databaseUrl = process.env.DATABASE_URL;
const store: AnyOrderStore = databaseUrl
  ? new PgOrderStore(databaseUrl)
  : new OrderStore(process.env.SQLITE_DB_PATH ?? resolve(import.meta.dirname, "../data.sqlite"));
const port = Number(process.env.PORT ?? 4000);

const server = createApiServer(store, config);
server.listen(port, () => {
  const mode = databaseUrl ? "neon-postgres" : "local-sqlite";
  console.log(`paid-to-granted API listening on http://localhost:${port} (store=${mode})`);
});
