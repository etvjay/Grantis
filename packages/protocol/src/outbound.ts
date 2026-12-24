import {
  CCTP_DOMAIN_AVALANCHE,
  CCTP_DOMAIN_STELLAR,
  CCTP_STANDARD_FINALITY_THRESHOLD,
} from "./cctp.js";
import { stellarUnitsToEvmUsdcExact } from "./units.js";

export interface StellarToFujiBurnParams {
  sourceDomain: number;
  destinationDomain: number;
  amountStellarUnits: bigint;
  expectedEvmReceiveUnits: bigint;
  burnTokenSacId: string;
  mintRecipientBytes32: `0x${string}`;
  minFinalityThreshold: number;
  maxFee: bigint;
}

export function evmAddressToBytes32(addr: `0x${string}`): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    throw new Error(`Invalid EVM address: ${addr}`);
  }
  return `0x${addr.slice(2).toLowerCase().padStart(64, "0")}`;
}

export function isProtocol30WAddress(strkey: string): boolean {
  return strkey.startsWith("W") && strkey.length > 50;
}

/**
 * Guards any CCTP/bridge route against Protocol 30 W-addresses.
 * W-addresses attach a 64-bit ID to a Soroban contract for native Stellar deposits only.
 */
export function assertCctpCompatibleAddress(strkey: string): void {
  if (isProtocol30WAddress(strkey)) {
    throw new Error("Protocol 30 W-addresses are restricted to native Stellar deposits, not CCTP");
  }
}

/**
 * Prepares outbound CCTP V2 burn parameters for Stellar Testnet (27) -> Avalanche Fuji (1).
 * Validates exact 7 -> 6 decimal conversion (rejecting non-zero 7th decimal dust).
 */
export function prepareStellarToFujiBurnParams(params: {
  stellarUnits: bigint;
  stellarUsdcSacId: string;
  recipientEvmAddress: `0x${string}`;
  minFinalityThreshold?: number;
  maxFee?: bigint;
}): StellarToFujiBurnParams {
  assertCctpCompatibleAddress(params.stellarUsdcSacId);
  const expectedEvmReceiveUnits = stellarUnitsToEvmUsdcExact(params.stellarUnits);
  return {
    sourceDomain: CCTP_DOMAIN_STELLAR,
    destinationDomain: CCTP_DOMAIN_AVALANCHE,
    amountStellarUnits: params.stellarUnits,
    expectedEvmReceiveUnits,
    burnTokenSacId: params.stellarUsdcSacId,
    mintRecipientBytes32: evmAddressToBytes32(params.recipientEvmAddress),
    minFinalityThreshold: params.minFinalityThreshold ?? CCTP_STANDARD_FINALITY_THRESHOLD,
    maxFee: params.maxFee ?? 0n,
  };
}
