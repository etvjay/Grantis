import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApiServer, type ApiConfig } from "./app.js";
import { OrderStore } from "./store.js";

const SAMPLE_CONFIG: ApiConfig = {
  fujiRpcUrl: "http://mock-fuji.invalid",
  fujiUsdcAddress: "0x5425890298aed601595a70AB815c96711a31Bc65",
  fujiPassContractAddress: "0x2222222222222222222222222222222222222222",
  fujiExplorerUrl: "https://testnet.snowtrace.io",
  stellarSourceChain: "stellar-2026-q1-2",
  avalancheDestChain: "Avalanche",
  stellarRouterContractId: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  stellarCctpForwarderId: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  stellarPayoutAccountG: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  stellarExplorerUrl: "https://stellar.expert/explorer/testnet",
  merchantHandle: "@studio",
  offerId: "studio_30d",
  netDueEvmUnits: 10_000_000n,
  netDueStellarUnits: 100_000_000n,
  orderTtlSeconds: 1800,
};

async function startServer(config: ApiConfig) {
  const store = new OrderStore(":memory:");
  const server = createApiServer(store, config);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    store,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          store.close();
          resolve();
        });
      }),
  };
}

function encodeGetPassReturn(active: boolean, expiresAtUnix: number, checkedBlock: number): string {
  const w1 = (active ? 1n : 0n).toString(16).padStart(64, "0");
  const w2 = BigInt(expiresAtUnix).toString(16).padStart(64, "0");
  const w3 = BigInt(checkedBlock).toString(16).padStart(64, "0");
  return `0x${w1}${w2}${w3}`;
}

test("order creation gives distinct M-addresses and blocks unpaid approval", async () => {
  const srv = await startServer(SAMPLE_CONFIG);
  try {
    const buyer = "0x1111111111111111111111111111111111111111";

    const r1 = await fetch(`${srv.baseUrl}/v1/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ buyerFujiWallet: buyer }),
    });
    assert.equal(r1.status, 201);
    const d1 = (await r1.json()) as any;
    assert.equal(d1.order.payment.status, "awaiting_payment");
    assert.equal(d1.order.grant.status, "not_ready");
    assert.equal(d1.depositForBurnWithHook.amount, "10000000");

    const r2 = await fetch(`${srv.baseUrl}/v1/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ buyerFujiWallet: buyer }),
    });
    const d2 = (await r2.json()) as any;
    assert.notEqual(d1.order.invoice.invoiceMuxedM, d2.order.invoice.invoiceMuxedM);

    // Submitting approval on unpaid order must be rejected (409)
    const unpaidApproval = await fetch(`${srv.baseUrl}/v1/orders/${d1.order.id}/approval-tx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ txHash: "aa".repeat(32) }),
    });
    assert.equal(unpaidApproval.status, 409);

    // Submitting Fuji burn tx moves payment track to confirming, leaves grant track untouched
    const burnTx = `0x${"bb".repeat(32)}`;
    const payRes = await fetch(`${srv.baseUrl}/v1/orders/${d1.order.id}/payment-tx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ txHash: burnTx }),
    });
    assert.equal(payRes.status, 200);
    const payData = (await payRes.json()) as any;
    assert.equal(payData.order.payment.status, "confirming");
    assert.equal(payData.order.grant.status, "not_ready");

    // Once worker marks payment paid + awaiting_approval, operator approval is allowed
    srv.store.updateOrder(d1.order.id, {
      paymentStatus: "paid",
      grantStatus: "awaiting_approval",
      settlementRef: `0x${"cc".repeat(32)}`,
    });
    const appRes = await fetch(`${srv.baseUrl}/v1/orders/${d1.order.id}/approval-tx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ txHash: "dd".repeat(32) }),
    });
    assert.equal(appRes.status, 200);
    const appData = (await appRes.json()) as any;
    assert.equal(appData.order.grant.status, "approval_submitted");
  } finally {
    await srv.close();
  }
});

test("GET /v1/access reads Fuji pass directly and returns 503 on RPC failure (never false)", async () => {
  let mode: "active" | "inactive" | "error" = "active";
  const srv = await startServer({
    ...SAMPLE_CONFIG,
    fetchImpl: async () => {
      if (mode === "error") {
        return new Response("RPC down", { status: 500 });
      }
      const result =
        mode === "active"
          ? encodeGetPassReturn(true, 1_800_000_000, 42_000_001)
          : encodeGetPassReturn(false, 0, 42_000_002);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
  try {
    const wallet = "0x1111111111111111111111111111111111111111";

    mode = "active";
    const rActive = await fetch(`${srv.baseUrl}/v1/access/${wallet}`);
    assert.equal(rActive.status, 200);
    const dActive = (await rActive.json()) as any;
    assert.equal(dActive.active, true);
    assert.equal(dActive.checkedBlock, 42_000_001);

    mode = "inactive";
    const rInactive = await fetch(`${srv.baseUrl}/v1/access/${wallet}`);
    assert.equal(rInactive.status, 200);
    const dInactive = (await rInactive.json()) as any;
    assert.equal(dInactive.active, false);

    mode = "error";
    const rErr = await fetch(`${srv.baseUrl}/v1/access/${wallet}`);
    assert.equal(rErr.status, 503);
    const dErr = (await rErr.json()) as any;
    assert.equal(dErr.error, "access_unavailable");
    assert.equal("active" in dErr, false);

    const rBad = await fetch(`${srv.baseUrl}/v1/access/not-an-address`);
    assert.equal(rBad.status, 400);
  } finally {
    await srv.close();
  }
});

test("GET /v1/members/pilot/resource gates on active Fuji pass (denies unpaid and missing wallet)", async () => {
  const wallet = "0x3333333333333333333333333333333333333333";
  let active = false;
  const mockFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: encodeGetPassReturn(active, active ? 1_900_000_000 : 0, 42_000_009),
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );

  const srv = await startServer({ ...SAMPLE_CONFIG, fetchImpl: mockFetch });
  try {
    // Missing wallet (even if caller possesses a receipt token header) -> 400
    const rNoWallet = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { "x-receipt-token": "some-receipt-token" },
    });
    assert.equal(rNoWallet.status, 400);

    // Unpaid wallet -> 403 pass_required
    const rDenied = await fetch(`${srv.baseUrl}/v1/members/pilot/resource?wallet=${wallet}`);
    assert.equal(rDenied.status, 403);
    const dDenied = (await rDenied.json()) as any;
    assert.equal(dDenied.error, "pass_required");

    // Active Fuji pass -> 200 with members-only resource
    active = true;
    const rAllowed = await fetch(`${srv.baseUrl}/v1/members/pilot/resource?wallet=${wallet}`);
    assert.equal(rAllowed.status, 200);
    const dAllowed = (await rAllowed.json()) as any;
    assert.equal(dAllowed.granted, true);
    assert.equal(dAllowed.merchantHandle, "@pilot");
    assert.ok(dAllowed.resource?.bookingUrl);
  } finally {
    await srv.close();
  }
});
