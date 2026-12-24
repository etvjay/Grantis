import assert from "node:assert/strict";
import test from "node:test";
import { OrderStore } from "@paid-to-granted/api";
import {
  PASS_DURATION_30_DAYS_SECONDS,
  computeOrderKey,
  computeRouteHash,
  deriveMuxedAddress,
} from "@paid-to-granted/protocol";
import { reconcileStellarSettlement } from "./stellarSettlement.js";

const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const PAYOUT_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const NETWORK = "Test SDF Network ; September 2015";

test("reconcileStellarSettlement enforces SAC transfer checks and ledger close deadline", () => {
  const store = new OrderStore(":memory:");
  try {
    const muxed = deriveMuxedAddress(PAYOUT_G, 7n);
    const expiresAt = "2026-12-24T12:00:00.000Z";
    const order = store.createOrder({
      orderKey: computeOrderKey("ord_strict_7"),
      routeHash: computeRouteHash({
        sourceChain: "stellar-2026-q1-2",
        destinationChain: "Avalanche",
        stellarRouterId: FORWARDER,
        avalanchePassAddress: "0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389",
      }),
      offerId: "studio_30d",
      merchantHandle: "@studio",
      buyerFujiWallet: "0x1111111111111111111111111111111111111111",
      payoutAccountG: PAYOUT_G,
      invoiceTag: 7n,
      invoiceMuxedM: muxed,
      netDueEvmUnits: "10000000",
      netDueStellarUnits: "100000000",
      passDurationSeconds: Number(PASS_DURATION_30_DAYS_SECONDS),
      expiresAt,
    });

    // 1. Direct transfer bypassing CctpForwarder -> in_review
    const wrongSender = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      expectedCctpForwarderId: FORWARDER,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "11".repeat(32),
        ledgerSequence: 100,
        ledgerClosedAt: "2026-12-24T11:55:00.000Z",
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
        sacTransfer: {
          fromContractId: "CWRONGFORWARDER",
          toAccountG: PAYOUT_G,
          toMuxedId: "7",
          amountUnits: 100_000_000n,
        },
      },
    });
    assert.equal(wrongSender.matched, false);
    assert.ok(wrongSender.reason.startsWith("sac_wrong_sender"));

    // 2. Mismatched to_muxed_id -> in_review
    const wrongTag = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      expectedCctpForwarderId: FORWARDER,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "22".repeat(32),
        ledgerSequence: 101,
        ledgerClosedAt: "2026-12-24T11:55:00.000Z",
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
        sacTransfer: {
          fromContractId: FORWARDER,
          toAccountG: PAYOUT_G,
          toMuxedId: "99",
          amountUnits: 100_000_000n,
        },
      },
    });
    assert.equal(wrongTag.matched, false);
    assert.ok(wrongTag.reason.startsWith("sac_muxed_id_mismatch"));

    // 3. Late ledger close time -> in_review (late_settlement)
    const late = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      expectedCctpForwarderId: FORWARDER,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "33".repeat(32),
        ledgerSequence: 102,
        ledgerClosedAt: "2026-12-24T12:05:00.000Z",
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
        sacTransfer: {
          fromContractId: FORWARDER,
          toAccountG: PAYOUT_G,
          toMuxedId: "7",
          amountUnits: 100_000_000n,
        },
      },
    });
    assert.equal(late.matched, false);
    assert.equal(late.reason, "late_settlement");

    // 4. Exact match with valid SAC transfer and on-time ledger close -> paid + awaiting_approval
    const ok = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      expectedCctpForwarderId: FORWARDER,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: "44".repeat(32),
        ledgerSequence: 103,
        ledgerClosedAt: "2026-12-24T11:59:59.000Z",
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: 100_000_000n,
        sacTransfer: {
          fromContractId: FORWARDER,
          toAccountG: PAYOUT_G,
          toMuxedId: "7",
          amountUnits: 100_000_000n,
        },
      },
    });
    assert.equal(ok.matched, true);
    assert.equal(ok.order.paymentStatus, "paid");
    assert.equal(ok.order.grantStatus, "awaiting_approval");
  } finally {
    store.close();
  }
});
