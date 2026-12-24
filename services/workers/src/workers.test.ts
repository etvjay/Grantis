import assert from "node:assert/strict";
import test from "node:test";
import { OrderStore } from "@paid-to-granted/api";
import {
  CCTP_DOMAIN_AVALANCHE,
  CCTP_DOMAIN_STELLAR,
  PASS_DURATION_30_DAYS_SECONDS,
  buildCctpForwarderHookData,
  computeOrderKey,
  computeRouteHash,
  contractStrkeyToBytes32,
  deriveMuxedAddress,
} from "@paid-to-granted/protocol";
import { pollIrisForFujiBurn } from "./circleIris.js";
import { reconcileStellarSettlement, recordFujiGrantConfirmed } from "./stellarSettlement.js";

const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const PAYOUT_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const NETWORK = "Test SDF Network ; September 2015";

function buildRawCctpMessage(params: {
  amount: bigint;
  muxed: string;
  destinationCallerC?: string;
}): `0x${string}` {
  const hookBytes = Buffer.from(buildCctpForwarderHookData(params.muxed).slice(2), "hex");
  const callerBytes = Buffer.from(
    contractStrkeyToBytes32(params.destinationCallerC ?? FORWARDER).slice(2),
    "hex"
  );
  const msg = Buffer.alloc(148 + 228 + hookBytes.length);
  msg.writeUInt32BE(1, 0);
  msg.writeUInt32BE(CCTP_DOMAIN_AVALANCHE, 4);
  msg.writeUInt32BE(CCTP_DOMAIN_STELLAR, 8);
  Buffer.alloc(32, 0xaa).copy(msg, 12); // nonce
  callerBytes.copy(msg, 108); // destinationCaller
  msg.writeUInt32BE(2000, 140);
  msg.writeUInt32BE(2000, 144);

  const body = 148;
  msg.writeUInt32BE(1, body);
  callerBytes.copy(msg, body + 36); // mintRecipient
  msg.writeBigUInt64BE(params.amount, body + 68 + 24);
  hookBytes.copy(msg, body + 228);
  return `0x${msg.toString("hex")}`;
}

test("pollIrisForFujiBurn handles pending, complete match, and amount mismatch", async () => {
  const muxed = deriveMuxedAddress(PAYOUT_G, 7n);
  const goodMsg = buildRawCctpMessage({ amount: 10_000_000n, muxed });
  const shortMsg = buildRawCctpMessage({ amount: 9_500_000n, muxed });

  const pending = await pollIrisForFujiBurn({
    irisHost: "https://iris.mock",
    burnTxHash: `0x${"11".repeat(32)}`,
    expectedCctpForwarderC: FORWARDER,
    expectedEvmAmountUnits: 10_000_000n,
    expectedInvoiceMuxedM: muxed,
    fetchImpl: async () => new Response(JSON.stringify({ messages: [{ status: "pending_confirmations" }] })),
  });
  assert.equal(pending.state, "pending");

  const complete = await pollIrisForFujiBurn({
    irisHost: "https://iris.mock",
    burnTxHash: `0x${"11".repeat(32)}`,
    expectedCctpForwarderC: FORWARDER,
    expectedEvmAmountUnits: 10_000_000n,
    expectedInvoiceMuxedM: muxed,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          messages: [{ status: "complete", message: goodMsg, attestation: `0x${"ee".repeat(65)}` }],
        })
      ),
  });
  assert.equal(complete.state, "complete");
  if (complete.state === "complete") {
    assert.equal(complete.amountEvmUnits, 10_000_000n);
    assert.equal(complete.forwardRecipientMuxed, muxed);
  }

  const mismatch = await pollIrisForFujiBurn({
    irisHost: "https://iris.mock",
    burnTxHash: `0x${"11".repeat(32)}`,
    expectedCctpForwarderC: FORWARDER,
    expectedEvmAmountUnits: 10_000_000n,
    expectedInvoiceMuxedM: muxed,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          messages: [{ status: "complete", message: shortMsg, attestation: `0x${"ee".repeat(65)}` }],
        })
      ),
  });
  assert.equal(mismatch.state, "review");
});

test("reconcileStellarSettlement promotes exact match to paid+awaiting_approval and routes mismatches to in_review", () => {
  const store = new OrderStore(":memory:");
  try {
    const muxed = deriveMuxedAddress(PAYOUT_G, 1n);
    const otherMuxed = deriveMuxedAddress(PAYOUT_G, 2n);
    const order = store.createOrder({
      orderKey: computeOrderKey("ord_1"),
      routeHash: computeRouteHash({
        sourceChain: "stellar-2026-q1-2",
        destinationChain: "Avalanche",
        stellarRouterId: FORWARDER,
        avalanchePassAddress: "0x2222222222222222222222222222222222222222",
      }),
      offerId: "studio_30d",
      merchantHandle: "@studio",
      buyerFujiWallet: "0x1111111111111111111111111111111111111111",
      payoutAccountG: PAYOUT_G,
      invoiceTag: 1n,
      invoiceMuxedM: muxed,
      netDueEvmUnits: "10000000",
      netDueStellarUnits: "100000000",
      passDurationSeconds: Number(PASS_DURATION_30_DAYS_SECONDS),
      expiresAt: new Date(Date.now() + 1800_000).toISOString(),
    });

    // Underpayment -> in_review, grant remains not_ready
    const under = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "ab".repeat(32),
        ledgerSequence: 100,
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 99_000_000n,
      },
    });
    assert.equal(under.matched, false);
    assert.equal(under.order.paymentStatus, "in_review");
    assert.equal(under.order.grantStatus, "not_ready");

    // Wrong muxed recipient -> in_review
    const wrongRecipient = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "cd".repeat(32),
        ledgerSequence: 101,
        eventIndex: 0,
        forwardRecipientMuxed: otherMuxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
      },
    });
    assert.equal(wrongRecipient.matched, false);
    assert.equal(wrongRecipient.order.paymentReviewReason, "wrong_forward_recipient");

    // Exact match -> paid + awaiting_approval with settlementRef
    const ok = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "ef".repeat(32),
        ledgerSequence: 102,
        eventIndex: 1,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
      },
    });
    assert.equal(ok.matched, true);
    assert.equal(ok.order.paymentStatus, "paid");
    assert.equal(ok.order.grantStatus, "awaiting_approval");
    assert.ok(ok.settlementRef.startsWith("0x"));

    // Fuji grant confirmation -> granted (Track 2 completes independently)
    const granted = recordFujiGrantConfirmed({
      store,
      orderId: order.id,
      fujiGrantTxHash: `0x${"77".repeat(32)}`,
      fujiGrantBlock: 50_000_123,
      grantedAtIso: "2026-12-24T12:00:00.000Z",
      expiresAtIso: "2027-01-23T12:00:00.000Z",
      axelarCommandId: `0x${"88".repeat(32)}`,
    });
    assert.equal(granted.grantStatus, "granted");
    assert.equal(granted.fujiGrantBlock, 50_000_123);
  } finally {
    store.close();
  }
});
