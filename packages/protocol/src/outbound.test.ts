import assert from "node:assert/strict";
import test from "node:test";
import { CCTP_DOMAIN_AVALANCHE, CCTP_DOMAIN_STELLAR } from "./cctp.js";
import {
  assertCctpCompatibleAddress,
  evmAddressToBytes32,
  isProtocol30WAddress,
  prepareStellarToFujiBurnParams,
} from "./outbound.js";

const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const FUJI_RECIP = "0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a" as const;

test("prepareStellarToFujiBurnParams converts 7->6 decimals and left-pads EVM recipient", () => {
  const params = prepareStellarToFujiBurnParams({
    stellarUnits: 100_000_000n,
    stellarUsdcSacId: USDC_SAC,
    recipientEvmAddress: FUJI_RECIP,
  });
  assert.equal(params.sourceDomain, CCTP_DOMAIN_STELLAR);
  assert.equal(params.destinationDomain, CCTP_DOMAIN_AVALANCHE);
  assert.equal(params.expectedEvmReceiveUnits, 10_000_000n);
  assert.equal(
    params.mintRecipientBytes32,
    evmAddressToBytes32(FUJI_RECIP)
  );
  assert.equal(params.mintRecipientBytes32.length, 66);

  // Rejects non-zero 7th decimal dust on outbound burn
  assert.throws(
    () =>
      prepareStellarToFujiBurnParams({
        stellarUnits: 100_000_001n,
        stellarUsdcSacId: USDC_SAC,
        recipientEvmAddress: FUJI_RECIP,
      }),
    /7th decimal non-zero/
  );
});

test("Protocol 30 W-addresses are explicitly rejected on CCTP routes", () => {
  const wAddr = "WAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  assert.equal(isProtocol30WAddress(wAddr), true);
  assert.equal(isProtocol30WAddress(USDC_SAC), false);
  assert.throws(() => assertCctpCompatibleAddress(wAddr), /restricted to native Stellar deposits/);
  assert.doesNotThrow(() => assertCctpCompatibleAddress(USDC_SAC));
});
