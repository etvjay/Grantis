import { createApiServer, PgOrderStore, OrderStore } from "../api/dist/index.js";

const DEFAULT_CONFIG = {
  fujiRpcUrl: process.env.FUJI_RPC_URL ?? "https://api.avax-test.network/ext/bc/C/rpc",
  fujiUsdcAddress: (process.env.FUJI_USDC_ADDRESS ?? "0x5425890298aed601595a70AB815c96711a31Bc65") as `0x${string}`,
  fujiPassContractAddress:
    process.env.FUJI_PASS_CONTRACT_ADDRESS ?? "0x580347826406e936213645e79E71434EF7C0593e",
  fujiExplorerUrl: "https://testnet.snowtrace.io",
  stellarSourceChain: "stellar-2026-q1-2",
  avalancheDestChain: "Avalanche",
  stellarRouterContractId:
    process.env.STELLAR_ROUTER_CONTRACT_ID ??
    "CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD",
  stellarCctpForwarderId:
    process.env.STELLAR_CCTP_FORWARDER_ID ??
    "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  stellarPayoutAccountG:
    process.env.STELLAR_PAYOUT_ACCOUNT_G ??
    "GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR",
  stellarExplorerUrl: "https://stellar.expert/explorer/testnet",
  merchantHandle: "@studio",
  offerId: "studio-pass-30d",
  netDueEvmUnits: 10_000_000n,
  netDueStellarUnits: 100_000_000n,
  orderTtlSeconds: 3600,
};

let serverUrlPromise: Promise<string> | null = null;

async function ensureServerUrl(): Promise<string> {
  if (!serverUrlPromise) {
    serverUrlPromise = (async () => {
      const dbUrl = process.env.DATABASE_URL;
      const store = dbUrl ? new PgOrderStore(dbUrl) : new OrderStore();
      const server = createApiServer(store, DEFAULT_CONFIG);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const addr = server.address();
      if (!addr || typeof addr !== "object") {
        throw new Error("Failed to bind internal API server");
      }
      return `http://127.0.0.1:${addr.port}`;
    })();
  }
  return serverUrlPromise;
}

const handler = {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type,authorization,x-receipt-token",
        },
      });
    }

    const base = await ensureServerUrl();
    const url = new URL(request.url);
    const target = `${base}${url.pathname}${url.search}`;

    const headers = new Headers(request.headers);
    headers.delete("host");

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const res = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
    });

    const outHeaders = new Headers(res.headers);
    outHeaders.set("access-control-allow-origin", "*");
    outHeaders.set("access-control-allow-methods", "GET,POST,OPTIONS");
    outHeaders.set("access-control-allow-headers", "content-type,authorization,x-receipt-token");

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: outHeaders,
    });
  },
};

export default handler;
