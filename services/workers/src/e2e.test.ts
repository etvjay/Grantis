import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { OrderStore, createApiServer, type ApiConfig } from "@paid-to-granted/api";
import {
  CCTP_DOMAIN_AVALANCHE,
  CCTP_DOMAIN_STELLAR,
  buildCctpForwarderHookData,
  contractStrkeyToBytes32,
} from "@paid-to-granted/protocol";
import { runWorkerTick } from "./runner.js";
import { reconcileStellarSettlement } from "./stellarSettlement.js";

const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const PAYOUT_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const PASS_ADDR = "0x2222222222222222222222222222222222222222";
const BUYER = "0x1111111111111111111111111111111111111111";

function encodeGetPass(active: boolean, expiresAtUnix: number, block: number): string {
  return (
    "0x" +
    (active ? 1n : 0n).toString(16).padStart(64, "0") +
    BigInt(expiresAtUnix).toString(16).padStart(64, "0") +
    BigInt(block).toString(16).padStart(64, "0")
  );
}

function buildGoodIrisMessage(muxed: string): `0x${string}` {
  const hookBytes = Buffer.from(buildCctpForwarderHookData(muxed).slice(2), "hex");
  const callerBytes = Buffer.from(contractStrkeyToBytes32(FORWARDER).slice(2), "hex");
  const msg = Buffer.alloc(148 + 228 + hookBytes.length);
  msg.writeUInt32BE(1, 0);
  msg.writeUInt32BE(CCTP_DOMAIN_AVALANCHE, 4);
  msg.writeUInt32BE(CCTP_DOMAIN_STELLAR, 8);
  Buffer.alloc(32, 0xaa).copy(msg, 12);
  callerBytes.copy(msg, 108);
  msg.writeUInt32BE(2000, 140);
  msg.writeUInt32BE(2000, 144);
  msg.writeUInt32BE(1, 148);
  callerBytes.copy(msg, 148 + 36);
  msg.writeBigUInt64BE(10_000_000n, 148 + 68 + 24);
  hookBytes.copy(msg, 148 + 228);
  return `0x${msg.toString("hex")}`;
}

test("full two-track lifecycle: checkout -> burn -> iris -> stellar paid -> approval -> fuji granted", async () => {
  let fujiActive = false;
  let fujiRpcDown = false;
  let irisMsgHex: `0x${string}` = "0x";

  const mockExternalFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("iris.mock")) {
      return new Response(
        JSON.stringify({
          messages: [{ status: "complete", message: irisMsgHex, attestation: `0x${"ee".repeat(65)}` }],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.includes("fuji.mock")) {
      if (fujiRpcDown) return new Response("down", { status: 503 });
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: encodeGetPass(fujiActive, fujiActive ? 1_800_000_000 : 0, 55_000_000),
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const store = new OrderStore(":memory:");
  const config: ApiConfig = {
    fujiRpcUrl: "https://fuji.mock",
    fujiUsdcAddress: "0x5425890298aed601595a70AB815c96711a31Bc65",
    fujiPassContractAddress: PASS_ADDR,
    fujiExplorerUrl: "https://testnet.snowtrace.io",
    stellarSourceChain: "stellar-2026-q1-2",
    avalancheDestChain: "Avalanche",
    stellarRouterContractId: FORWARDER,
    stellarCctpForwarderId: FORWARDER,
    stellarPayoutAccountG: PAYOUT_G,
    stellarExplorerUrl: "https://stellar.expert/explorer/testnet",
    merchantHandle: "@studio",
    offerId: "studio_30d",
    netDueEvmUnits: 10_000_000n,
    netDueStellarUnits: 100_000_000n,
    orderTtlSeconds: 1800,
    fetchImpl: mockExternalFetch,
  };

  const server = createApiServer(store, config);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Buyer creates order
    const createRes = await fetch(`${baseUrl}/v1/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ buyerFujiWallet: BUYER }),
    });
    assert.equal(createRes.status, 201);
    const { order: created } = (await createRes.json()) as any;
    irisMsgHex = buildGoodIrisMessage(created.invoice.invoiceMuxedM);

    // 2. Buyer submits Fuji burn tx
    const payTxRes = await fetch(`${baseUrl}/v1/orders/${created.id}/payment-tx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ txHash: `0x${"11".repeat(32)}` }),
    });
    assert.equal(payTxRes.status, 200);
    assert.equal(((await payTxRes.json()) as any).order.payment.status, "confirming");

    // 3. Worker tick fetches Circle Iris attestation
    const tick1 = await runWorkerTick({
      store,
      irisHost: "https://iris.mock",
      cctpForwarderC: FORWARDER,
      fujiRpcUrl: "https://fuji.mock",
      fujiPassContractAddress: PASS_ADDR,
      fetchImpl: mockExternalFetch,
    });
    assert.equal(tick1.irisAttested, 1);

    // 4. Relayer forwards exact 10 USDC on Stellar -> Track 1 paid, Track 2 awaiting_approval
    const matched = reconcileStellarSettlement({
      store,
      orderId: created.id,
      expectedUsdcSacId: USDC_SAC,
      event: {
        networkPassphrase: "Test SDF Network ; September 2015",
        txHashHex: "22".repeat(32),
        ledgerSequence: 700_001,
        eventIndex: 0,
        forwardRecipientMuxed: created.invoice.invoiceMuxedM,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
      },
    });
    assert.equal(matched.matched, true);
    assert.equal(matched.order.paymentStatus, "paid");
    assert.equal(matched.order.grantStatus, "awaiting_approval");

    // 5. Studio submits Stellar passkey approval tx
    const approveRes = await fetch(`${baseUrl}/v1/orders/${created.id}/approval-tx`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ txHash: "33".repeat(32) }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(((await approveRes.json()) as any).order.grant.status, "approval_submitted");

    // 6. While Fuji pass is not yet active, worker moves grant track to delivery_pending
    const tick2 = await runWorkerTick({
      store,
      irisHost: "https://iris.mock",
      cctpForwarderC: FORWARDER,
      fujiRpcUrl: "https://fuji.mock",
      fujiPassContractAddress: PASS_ADDR,
      fetchImpl: mockExternalFetch,
    });
    assert.equal(tick2.grantConfirmed, 0);
    assert.equal(store.getOrderById(created.id)!.grantStatus, "delivery_pending");

    // 7. Transient RPC outage must NOT lose state, and GET /v1/access returns 503
    fujiRpcDown = true;
    const tick3 = await runWorkerTick({
      store,
      irisHost: "https://iris.mock",
      cctpForwarderC: FORWARDER,
      fujiRpcUrl: "https://fuji.mock",
      fujiPassContractAddress: PASS_ADDR,
      fetchImpl: mockExternalFetch,
    });
    assert.equal(tick3.grantErrors, 1);
    const errAccess = await fetch(`${baseUrl}/v1/access/${BUYER}`);
    assert.equal(errAccess.status, 503);

    // 8. Axelar GMP delivers pass on Fuji -> worker marks Track 2 granted & /v1/access returns true
    fujiRpcDown = false;
    fujiActive = true;
    const tick4 = await runWorkerTick({
      store,
      irisHost: "https://iris.mock",
      cctpForwarderC: FORWARDER,
      fujiRpcUrl: "https://fuji.mock",
      fujiPassContractAddress: PASS_ADDR,
      fetchImpl: mockExternalFetch,
    });
    assert.equal(tick4.grantConfirmed, 1);

    const finalReceipt = ((await (await fetch(`${baseUrl}/v1/orders/${created.id}`)).json()) as any)
      .order;
    assert.equal(finalReceipt.payment.status, "paid");
    assert.equal(finalReceipt.grant.status, "granted");
    assert.equal(finalReceipt.grant.fujiGrantBlock, 55_000_000);

    const liveAccess = (await (await fetch(`${baseUrl}/v1/access/${BUYER}`)).json()) as any;
    assert.equal(liveAccess.active, true);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
