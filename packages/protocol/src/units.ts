export const EVM_USDC_DECIMALS = 6;
export const STELLAR_USDC_DECIMALS = 7;
export const PASS_DURATION_30_DAYS_SECONDS = 2_592_000n;

/**
 * Convert an integer 6-decimal CCTP/EVM USDC amount to 7-decimal Stellar stroops.
 * Strictly integer-based (no floats).
 */
export function evmUsdcToStellarUnits(evmUnits: bigint): bigint {
  if (evmUnits < 0n) {
    throw new RangeError("USDC amount must be non-negative");
  }
  return evmUnits * 10n;
}

/**
 * Convert an integer 7-decimal Stellar USDC amount to 6-decimal CCTP/EVM units.
 * Throws if the 7th decimal place is non-zero (prevents silent truncation on invoice match).
 */
export function stellarUnitsToEvmUsdcExact(stellarUnits: bigint): bigint {
  if (stellarUnits < 0n) {
    throw new RangeError("USDC amount must be non-negative");
  }
  if (stellarUnits % 10n !== 0n) {
    throw new RangeError(
      `Stellar USDC amount ${stellarUnits.toString()} has sub-micro precision (7th decimal non-zero)`
    );
  }
  return stellarUnits / 10n;
}

/**
 * Parse a decimal string (e.g. "10" or "10.00") into exact integer base units.
 * Never uses parseFloat or Number arithmetic.
 */
export function parseDecimalToUnits(decimalStr: string, decimals: number): bigint {
  const trimmed = decimalStr.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid decimal amount: "${decimalStr}"`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > decimals) {
    throw new Error(
      `Too many decimal places in "${decimalStr}" for decimals=${decimals}`
    );
  }
  const paddedFrac = frac.padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(paddedFrac || "0");
}

/**
 * Format exact integer base units as a fixed decimal string without floats.
 */
export function formatUnitsToDecimal(units: bigint, decimals: number): string {
  if (units < 0n) {
    throw new RangeError("Units must be non-negative");
  }
  const scale = 10n ** BigInt(decimals);
  const whole = units / scale;
  const frac = (units % scale).toString().padStart(decimals, "0");
  return decimals === 0 ? whole.toString() : `${whole.toString()}.${frac}`;
}
