import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  CCTP_DOMAIN_AVALANCHE,
  CCTP_DOMAIN_STELLAR,
  CCTP_STANDARD_FINALITY_THRESHOLD,
  EVM_USDC_DECIMALS,
  GRANT_PAYLOAD_VERSION,
  PASS_DURATION_30_DAYS_SECONDS,
  STELLAR_USDC_DECIMALS,
  buildCctpForwarderHookData,
  computeOrderKey,
  computeRouteHash,
  computeSettlementRef,
  contractStrkeyToBytes32,
  bytes32ToContractStrkey,
  decodeGrantPayload,
  deriveMuxedAddress,
  encodeGrantPayload,
  evmUsdcToStellarUnits,
  formatUnitsToDecimal,
  parseCctpForwarderHookData,
  parseDecimalToUnits,
  parseMuxedAddress,
  parseRawCctpV2Message,
  prepareDepositForBurnWithHookParams,
  stellarUnitsToEvmUsdcExact,
} from "./index.js";

const TESTNET_FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const TESTNET_FUJI_USDC = "0x5425890298aed601595a70AB815c96711a31Bc65" as const;
const SAMPLE_PAYOUT_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const SAMPLE_BENEFICIARY = "0x1111111111111111111111111111111111111111" as const;
const SAMPLE_ROUTER_C = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const SAMPLE_PASS_EVM = "0x2222222222222222222222222222222222222222" as const;

test("unit conversions: 10 USDC integer math (6 <-> 7 decimals)", () => {
  assert.equal(parseDecimalToUnits("10", EVM_USDC_DECIMALS), 10_000_000n);
  assert.equal(parseDecimalToUnits("10.00", STELLAR_USDC_DECIMALS), 100_000_000n);
  assert.equal(evmUsdcToStellarUnits(10_000_000n), 100_000_000n);
  assert.equal(stellarUnitsToEvmUsdcExact(100_000_000n), 10_000_000n);
  assert.equal(formatUnitsToDecimal(100_000_000n, STELLAR_USDC_DECIMALS), "10.0000000");

  assert.throws(() => stellarUnitsToEvmUsdcExact(100_000_001n), /7th decimal non-zero/);
  assert.throws(() => parseDecimalToUnits("10.1234567", EVM_USDC_DECIMALS), /Too many decimal/);
  assert.throws(() => evmUsdcToStellarUnits(-1n), /non-negative/);
});

test("muxed M-address roundtrip preserves G-account and uint64 tag", () => {
  const tag = 81n;
  const muxed = deriveMuxedAddress(SAMPLE_PAYOUT_G, tag);
  assert.ok(muxed.startsWith("M"));
  const parsed = parseMuxedAddress(muxed);
  assert.equal(parsed.baseAccountG, SAMPLE_PAYOUT_G);
  assert.equal(parsed.invoiceTag, tag);

  // Two equal-price invoices with different tags produce distinct M-addresses
  const muxed2 = deriveMuxedAddress(SAMPLE_PAYOUT_G, 82n);
  assert.notEqual(muxed, muxed2);
});

test("CCTP forwarder contract bytes32 roundtrip", () => {
  const b32 = contractStrkeyToBytes32(TESTNET_FORWARDER);
  assert.equal(b32.length, 66);
  assert.equal(bytes32ToContractStrkey(b32), TESTNET_FORWARDER);
  assert.throws(() => contractStrkeyToBytes32(SAMPLE_PAYOUT_G), /Invalid Stellar contract/);
});

test("CCTP forwarder hook encoding/decoding and W-address rejection", () => {
  const muxed = deriveMuxedAddress(SAMPLE_PAYOUT_G, 81n);
  const hookHex = buildCctpForwarderHookData(muxed);
  const parsed = parseCctpForwarderHookData(hookHex);
  assert.equal(parsed.version, 0);
  assert.equal(parsed.forwardRecipient, muxed);
  assert.equal(parsed.trailingBytes, "0x");

  // Reject Protocol 30 W-addresses (unsupported in CCTP)
  assert.throws(
    () => buildCctpForwarderHookData("WAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"),
    /W-addresses are not supported/
  );
  // Reject non-zero reserved magic byte
  assert.throws(
    () => parseCctpForwarderHookData(`0x01${hookHex.slice(4)}` as `0x${string}`),
    /reserved magic/
  );
});

test("prepareDepositForBurnWithHookParams binds both recipient and caller to CctpForwarder", () => {
  const muxed = deriveMuxedAddress(SAMPLE_PAYOUT_G, 81n);
  const params = prepareDepositForBurnWithHookParams({
    stellarNetDueUnits: 100_000_000n,
    cctpForwarderContractId: TESTNET_FORWARDER,
    sourceUsdcAddress: TESTNET_FUJI_USDC,
    invoiceMuxedAddress: muxed,
  });
  const forwarderB32 = contractStrkeyToBytes32(TESTNET_FORWARDER);
  assert.equal(params.amount, 10_000_000n);
  assert.equal(params.destinationDomain, CCTP_DOMAIN_STELLAR);
  assert.equal(params.mintRecipient, forwarderB32);
  assert.equal(params.destinationCaller, forwarderB32);
  assert.equal(params.minFinalityThreshold, CCTP_STANDARD_FINALITY_THRESHOLD);
  assert.equal(parseCctpForwarderHookData(params.hookData).forwardRecipient, muxed);
});

test("parseRawCctpV2Message decodes binary header, body, amount, and hookData", () => {
  const muxed = deriveMuxedAddress(SAMPLE_PAYOUT_G, 81n);
  const hookHex = buildCctpForwarderHookData(muxed);
  const hookBytes = Buffer.from(hookHex.slice(2), "hex");
  const forwarderBytes = Buffer.from(
    contractStrkeyToBytes32(TESTNET_FORWARDER).slice(2),
    "hex"
  );

  const msg = Buffer.alloc(148 + 228 + hookBytes.length);
  msg.writeUInt32BE(1, 0); // version
  msg.writeUInt32BE(CCTP_DOMAIN_AVALANCHE, 4);
  msg.writeUInt32BE(CCTP_DOMAIN_STELLAR, 8);
  Buffer.alloc(32, 0xaa).copy(msg, 12); // nonce
  Buffer.alloc(32, 0xbb).copy(msg, 44); // sender
  Buffer.alloc(32, 0xcc).copy(msg, 76); // recipient (TokenMessengerMinter)
  forwarderBytes.copy(msg, 108); // destinationCaller (CctpForwarder)
  msg.writeUInt32BE(2000, 140); // minFinalityThreshold
  msg.writeUInt32BE(2000, 144); // finalityThresholdExecuted

  const body = 148;
  msg.writeUInt32BE(1, body + 0); // burn message version
  Buffer.alloc(32, 0x11).copy(msg, body + 4); // burnToken
  forwarderBytes.copy(msg, body + 36); // mintRecipient (CctpForwarder)
  // amount = 10_000_000 (0x989680) in uint256 BE
  msg.writeBigUInt64BE(10_000_000n, body + 68 + 24);
  Buffer.alloc(32, 0x22).copy(msg, body + 100); // messageSender
  msg.writeBigUInt64BE(0n, body + 132 + 24); // maxFee
  msg.writeBigUInt64BE(0n, body + 164 + 24); // feeExecuted
  msg.writeBigUInt64BE(0n, body + 196 + 24); // expirationBlock
  hookBytes.copy(msg, body + 228);

  const parsed = parseRawCctpV2Message(`0x${msg.toString("hex")}`);
  assert.equal(parsed.sourceDomain, CCTP_DOMAIN_AVALANCHE);
  assert.equal(parsed.destinationDomain, CCTP_DOMAIN_STELLAR);
  assert.equal(parsed.destinationCaller, contractStrkeyToBytes32(TESTNET_FORWARDER));
  assert.equal(parsed.burnMessage.mintRecipient, contractStrkeyToBytes32(TESTNET_FORWARDER));
  assert.equal(parsed.burnMessage.amount, 10_000_000n);
  assert.equal(parseCctpForwarderHookData(parsed.burnMessage.hookData).forwardRecipient, muxed);
});

test("grantPayload ABI encode/decode roundtrip and write golden vectors", () => {
  const orderId = "ord_81";
  const orderKey = computeOrderKey(orderId);
  const routeHash = computeRouteHash({
    sourceChain: "stellar-2026-q1-2",
    destinationChain: "Avalanche",
    stellarRouterId: SAMPLE_ROUTER_C,
    avalanchePassAddress: SAMPLE_PASS_EVM,
  });
  const settlementRef = computeSettlementRef({
    networkPassphrase: "Test SDF Network ; September 2015",
    ledgerSequence: 123456,
    txHashHex: `0x${"ab".repeat(32)}`,
    eventIndex: 2,
  });

  const payload = {
    version: GRANT_PAYLOAD_VERSION,
    routeHash,
    orderKey,
    settlementRef,
    beneficiary: SAMPLE_BENEFICIARY,
    durationSeconds: PASS_DURATION_30_DAYS_SECONDS,
  };
  const encoded = encodeGrantPayload(payload);
  const decoded = decodeGrantPayload(encoded);
  assert.deepEqual(decoded, payload);

  // Persist golden vectors for cross-language verification (Solidity + Rust)
  const muxed = deriveMuxedAddress(SAMPLE_PAYOUT_G, 81n);
  const fixturesPath = resolve(import.meta.dirname, "../../../tests/fixtures/golden-vectors.json");
  writeFileSync(
    fixturesPath,
    JSON.stringify(
      {
        version: "1.0.0",
        orderId,
        payoutAccountG: SAMPLE_PAYOUT_G,
        invoiceTag: "81",
        invoiceMuxedM: muxed,
        netDueEvmUnits: "10000000",
        netDueStellarUnits: "100000000",
        cctpForwarderC: TESTNET_FORWARDER,
        cctpForwarderBytes32: contractStrkeyToBytes32(TESTNET_FORWARDER),
        cctpHookDataHex: buildCctpForwarderHookData(muxed),
        grantPayload: {
          version: payload.version,
          sourceChain: "stellar-2026-q1-2",
          destinationChain: "Avalanche",
          stellarRouterId: SAMPLE_ROUTER_C,
          avalanchePassAddress: SAMPLE_PASS_EVM,
          routeHash: payload.routeHash,
          orderKey: payload.orderKey,
          settlementRef: payload.settlementRef,
          beneficiary: payload.beneficiary,
          durationSeconds: payload.durationSeconds.toString(),
          abiEncodedHex: encoded,
        },
      },
      null,
      2
    ) + "\n"
  );
});
