import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { privateKeyToAccount } from "viem/accounts";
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

test("GET /v1/members/pilot/resource requires SIWE wallet ownership AND active Fuji pass", async () => {
  const account = privateKeyToAccount(
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
  );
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
    // 1. Receipt token alone or spoofed query wallet -> 401
    const rNoSession = await fetch(
      `${srv.baseUrl}/v1/members/pilot/resource?wallet=${account.address}`,
      { headers: { "x-receipt-token": "some-receipt-token" } }
    );
    assert.equal(rNoSession.status, 401);
    assert.equal(((await rNoSession.json()) as any).error, "siwe_session_required");

    // 2. Forged session token -> 401
    const rForged = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { authorization: "Bearer sess_forged_token" },
    });
    assert.equal(rForged.status, 401);
    assert.equal(((await rForged.json()) as any).error, "invalid_siwe_session");

    // 3. Real SIWE challenge + signature -> valid sessionToken
    const rCh = await fetch(`${srv.baseUrl}/v1/auth/siwe/challenge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: account.address }),
    });
    assert.equal(rCh.status, 200);
    const ch = (await rCh.json()) as { nonce: string; message: string };
    const signature = await account.signMessage({ message: ch.message });

    const rVer = await fetch(`${srv.baseUrl}/v1/auth/siwe/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nonce: ch.nonce, signature }),
    });
    assert.equal(rVer.status, 200);
    const { sessionToken } = (await rVer.json()) as { sessionToken: string };

    // 4. Signed-in but unpaid wallet -> 403 pass_required
    const rDenied = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { authorization: `Bearer ${sessionToken}` },
    });
    assert.equal(rDenied.status, 403);
    assert.equal(((await rDenied.json()) as any).error, "pass_required");

    // 5. Even with active Fuji pass, no @pilot grant order row -> fail closed (403)
    active = true;
    const rNoOrder = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { authorization: `Bearer ${sessionToken}` },
    });
    assert.equal(rNoOrder.status, 403);

    // 6. Seed a confirmed @studio grant ONLY -> STILL denied at @pilot (403)
    const studioOrd = await srv.store.createOrder({
      orderKey: `0x${"1".repeat(64)}`,
      routeHash: `0x${"2".repeat(64)}`,
      offerId: "studio_30d",
      merchantHandle: "@studio",
      buyerFujiWallet: account.address,
      payoutAccountG: SAMPLE_CONFIG.stellarPayoutAccountG,
      invoiceTag: 999n,
      invoiceMuxedM: "MSTUDIO_TEST",
      netDueEvmUnits: "10000000",
      netDueStellarUnits: "100000000",
      passDurationSeconds: 2592000,
      expiresAt: "2030-01-01T00:00:00.000Z",
    });
    await srv.store.updateOrder(studioOrd.id, {
      paymentStatus: "paid",
      grantStatus: "granted",
      passExpiresAt: "2030-01-01T00:00:00.000Z",
    });
    const rWrongMerchant = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { authorization: `Bearer ${sessionToken}` },
    });
    assert.equal(rWrongMerchant.status, 403);

    // 7. Seed a confirmed unexpired @pilot grant + active Fuji pass -> 200 unlocked!
    const pilotOrd = await srv.store.createOrder({
      orderKey: `0x${"3".repeat(64)}`,
      routeHash: `0x${"2".repeat(64)}`,
      offerId: "pilot_30d",
      merchantHandle: "@pilot",
      buyerFujiWallet: account.address,
      payoutAccountG: SAMPLE_CONFIG.stellarPayoutAccountG,
      invoiceTag: 1000n,
      invoiceMuxedM: "MPILOT_TEST",
      netDueEvmUnits: "10000000",
      netDueStellarUnits: "100000000",
      passDurationSeconds: 2592000,
      expiresAt: "2030-01-01T00:00:00.000Z",
    });
    await srv.store.updateOrder(pilotOrd.id, {
      paymentStatus: "paid",
      grantStatus: "granted",
      passExpiresAt: "2030-01-01T00:00:00.000Z",
    });
    const rAllowed = await fetch(`${srv.baseUrl}/v1/members/pilot/resource`, {
      headers: { authorization: `Bearer ${sessionToken}` },
    });
    assert.equal(rAllowed.status, 200);
    const dAllowed = (await rAllowed.json()) as any;
    assert.equal(dAllowed.granted, true);
    assert.equal(dAllowed.merchantHandle, "@pilot");
    assert.equal(dAllowed.wallet, account.address.toLowerCase());
    assert.ok(dAllowed.resource?.bookingUrl);
  } finally {
    await srv.close();
  }
});

test("checkout uses the USDC address of the chain the buyer pays from", async () => {
  const srv = await startServer(SAMPLE_CONFIG);
  try {
    const expected: Record<string, string> = {
      "avalanche-fuji": "0x5425890298aed601595a70AB815c96711a31Bc65",
      "ethereum-sepolia": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      "base-sepolia": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    };
    for (const [sourceChain, usdc] of Object.entries(expected)) {
      const res = await fetch(`${srv.baseUrl}/v1/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          buyerFujiWallet: "0x1111111111111111111111111111111111111111",
          sourceChain,
        }),
      });
      const body = (await res.json()) as any;
      assert.equal(body.depositForBurnWithHook.burnToken, usdc, sourceChain);
    }
  } finally {
    await srv.close();
  }
});

test("operator routes reject everyone when no token is configured", async () => {
  const token = process.env.OPERATOR_API_TOKEN;
  const allow = process.env.ALLOW_UNAUTHENTICATED_OPERATOR;
  delete process.env.OPERATOR_API_TOKEN;
  delete process.env.ALLOW_UNAUTHENTICATED_OPERATOR;
  const srv = await startServer(SAMPLE_CONFIG);
  try {
    assert.equal((await fetch(`${srv.baseUrl}/v1/orders`)).status, 401);
    const disable = await fetch(`${srv.baseUrl}/v1/merchants/%40studio/disable`, { method: "POST" });
    assert.equal(disable.status, 401);
  } finally {
    if (token !== undefined) process.env.OPERATOR_API_TOKEN = token;
    if (allow !== undefined) process.env.ALLOW_UNAUTHENTICATED_OPERATOR = allow;
    await srv.close();
  }
});

test("attestation derives sourceChain from cctpMessageHex and falls back to avalanche-fuji", async () => {
  const makeMsgHex = (sourceDomain: number): `0x${string}` => {
    const buf = Buffer.alloc(148 + 228);
    buf.writeUInt32BE(1, 0);
    buf.writeUInt32BE(sourceDomain, 4);
    buf.writeUInt32BE(27, 8);
    return `0x${buf.toString("hex")}`;
  };

  const srv = await startServer(SAMPLE_CONFIG);
  try {
    const cases: Array<{ label: string; msgHex: `0x${string}` | null; expected: string }> = [
      { label: "base-sepolia", msgHex: makeMsgHex(6), expected: "base-sepolia" },
      { label: "ethereum-sepolia", msgHex: makeMsgHex(0), expected: "ethereum-sepolia" },
      { label: "avalanche-fuji", msgHex: makeMsgHex(1), expected: "avalanche-fuji" },
      { label: "missing", msgHex: null, expected: "avalanche-fuji" },
    ];
    for (const c of cases) {
      const createdRes = await fetch(`${srv.baseUrl}/v1/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          buyerFujiWallet: "0x1111111111111111111111111111111111111111",
          sourceChain: "avalanche-fuji",
        }),
      });
      const created = (await createdRes.json()) as { order: { id: string } };
      if (c.msgHex) {
        await srv.store.updateOrder(created.order.id, { cctpMessageHex: c.msgHex });
      }
      const attRes = await fetch(`${srv.baseUrl}/v1/orders/${created.order.id}/attestation`);
      assert.equal(attRes.status, 200, c.label);
      const attBody = (await attRes.json()) as {
        attestation: { payload: { sourceChain: string } };
      };
      assert.equal(attBody.attestation.payload.sourceChain, c.expected, c.label);
    }
  } finally {
    await srv.close();
  }
});
