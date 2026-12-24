import assert from "node:assert/strict";
import { Keypair } from "../services/workers/node_modules/@stellar/stellar-sdk/lib/index.js";
import {
  PASS_DURATION_30_DAYS_SECONDS,
  computeOrderKey,
  computeRouteHash,
  deriveMuxedAddress,
} from "../packages/protocol/dist/index.js";
import { OrderStore } from "../services/api/dist/index.js";
import { reconcileStellarSettlement } from "../services/workers/dist/index.js";

const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const NETWORK = "Test SDF Network ; September 2015";
const PASS_ADDR = "0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389";
const ROUTER_ID = "CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD";

const operators = ["@alpha", "@beta", "@gamma"].map((handle) => ({
  handle,
  payoutG: Keypair.random().publicKey(),
}));

const store = new OrderStore(":memory:");
const seenMuxed = new Set();
const metrics = {
  totalOrders: 0,
  uniqueMuxedAddresses: 0,
  autoMatchedPaid: 0,
  routedToReview: 0,
  falseMatches: 0,
  reviewReasons: {},
  perOperator: {},
};

const expiresAt = "2026-12-24T22:00:00.000Z";
const onTimeClosed = "2026-12-24T21:55:00.000Z";
const lateClosed = "2026-12-24T22:05:00.000Z";

let seq = 1;
for (const op of operators) {
  const opStats = { orders: 0, paid: 0, inReview: 0 };
  const scenarioKinds = [
    "exact",
    "exact",
    "exact",
    "exact",
    "exact",
    "exact",
    "underpaid",
    "wrong_muxed_id",
    "sac_wrong_sender",
    "late_settlement",
  ];

  for (const kind of scenarioKinds) {
    const tag = BigInt(seq++);
    const muxed = deriveMuxedAddress(op.payoutG, tag);
    assert.equal(seenMuxed.has(muxed), false, "muxed M-address collision");
    seenMuxed.add(muxed);

    const order = store.createOrder({
      orderKey: computeOrderKey(`exp_${op.handle}_${tag}`),
      routeHash: computeRouteHash({
        sourceChain: "stellar-2026-q1-2",
        destinationChain: "Avalanche",
        stellarRouterId: ROUTER_ID,
        avalanchePassAddress: PASS_ADDR,
      }),
      offerId: "studio_30d",
      merchantHandle: op.handle,
      buyerFujiWallet: `0x${tag.toString(16).padStart(40, "0")}`,
      payoutAccountG: op.payoutG,
      invoiceTag: tag,
      invoiceMuxedM: muxed,
      netDueEvmUnits: "10000000",
      netDueStellarUnits: "100000000",
      passDurationSeconds: Number(PASS_DURATION_30_DAYS_SECONDS),
      expiresAt,
    });

    metrics.totalOrders += 1;
    opStats.orders += 1;

    const amount = kind === "underpaid" ? 99_999_999n : 100_000_000n;
    const toMuxedId = kind === "wrong_muxed_id" ? (tag + 999n).toString() : tag.toString();
    const fromContractId = kind === "sac_wrong_sender" ? "CUNTRUSTEDDIRECT" : FORWARDER;
    const ledgerClosedAt = kind === "late_settlement" ? lateClosed : onTimeClosed;

    const res = reconcileStellarSettlement({
      store,
      orderId: order.id,
      expectedUsdcSacId: USDC_SAC,
      expectedCctpForwarderId: FORWARDER,
      event: {
        networkPassphrase: NETWORK,
        txHashHex: tag.toString(16).padStart(64, "0"),
        ledgerSequence: 6_425_000 + Number(tag),
        ledgerClosedAt,
        eventIndex: 0,
        forwardRecipientMuxed: muxed,
        tokenContractId: USDC_SAC,
        amountUnits: amount,
        sacTransfer: {
          fromContractId,
          toAccountG: op.payoutG,
          toMuxedId,
          amountUnits: amount,
        },
      },
    });

    if (kind === "exact") {
      assert.equal(res.matched, true);
      metrics.autoMatchedPaid += 1;
      opStats.paid += 1;
    } else {
      if (res.matched) metrics.falseMatches += 1;
      assert.equal(res.matched, false, `expected ${kind} to route to in_review`);
      assert.equal(res.order.paymentStatus, "in_review");
      assert.equal(res.order.grantStatus, "not_ready");
      metrics.routedToReview += 1;
      opStats.inReview += 1;
      const bucket = res.reason.split(":")[0];
      metrics.reviewReasons[bucket] = (metrics.reviewReasons[bucket] ?? 0) + 1;
    }
  }
  metrics.perOperator[op.handle] = opStats;
}

metrics.uniqueMuxedAddresses = seenMuxed.size;
store.close();
console.log(JSON.stringify(metrics, null, 2));
