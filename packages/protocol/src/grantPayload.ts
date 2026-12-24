import {
  decodeAbiParameters,
  encodeAbiParameters,
  getAddress,
  keccak256,
  parseAbiParameters,
  toBytes,
} from "viem";

export const GRANT_PAYLOAD_VERSION = 1;

const GRANT_PAYLOAD_ABI_PARAMS = parseAbiParameters(
  "uint32 version, bytes32 routeHash, bytes32 orderKey, bytes32 settlementRef, address beneficiary, uint64 durationSeconds"
);

export interface GrantPayload {
  version: number;
  routeHash: `0x${string}`;
  orderKey: `0x${string}`;
  settlementRef: `0x${string}`;
  beneficiary: `0x${string}`;
  durationSeconds: bigint;
}

/**
 * Compute deterministic orderKey bytes32 from an opaque order ID string.
 */
export function computeOrderKey(orderId: string): `0x${string}` {
  if (!orderId.trim()) {
    throw new Error("orderId must be non-empty");
  }
  return keccak256(toBytes(orderId));
}

/**
 * Compute deterministic routeHash binding source chain ID, destination chain ID,
 * Stellar router contract ID, and Avalanche pass receiver address.
 */
export function computeRouteHash(input: {
  sourceChain: string;
  destinationChain: string;
  stellarRouterId: string;
  avalanchePassAddress: `0x${string}`;
}): `0x${string}` {
  const checksummedPass = getAddress(input.avalanchePassAddress);
  return keccak256(
    encodeAbiParameters(
      parseAbiParameters("string, string, string, address"),
      [
        input.sourceChain,
        input.destinationChain,
        input.stellarRouterId,
        checksummedPass,
      ]
    )
  );
}

/**
 * Compute deterministic settlementRef bytes32 from a canonical Stellar SAC transfer event coordinate.
 */
export function computeSettlementRef(input: {
  networkPassphrase: string;
  ledgerSequence: number;
  txHashHex: `0x${string}`;
  eventIndex: number;
}): `0x${string}` {
  return keccak256(
    encodeAbiParameters(
      parseAbiParameters("string, uint64, bytes32, uint32"),
      [
        input.networkPassphrase,
        BigInt(input.ledgerSequence),
        input.txHashHex,
        input.eventIndex,
      ]
    )
  );
}

/**
 * ABI-encode the shared versioned grant payload carried over Axelar GMP.
 * Shared verbatim across TypeScript, Soroban Rust, and Solidity.
 */
export function encodeGrantPayload(payload: GrantPayload): `0x${string}` {
  if (payload.version !== GRANT_PAYLOAD_VERSION) {
    throw new Error(`Unsupported grant payload version: ${payload.version}`);
  }
  if (payload.durationSeconds <= 0n) {
    throw new RangeError("durationSeconds must be positive");
  }
  return encodeAbiParameters(GRANT_PAYLOAD_ABI_PARAMS, [
    payload.version,
    payload.routeHash,
    payload.orderKey,
    payload.settlementRef,
    getAddress(payload.beneficiary),
    payload.durationSeconds,
  ]);
}

/**
 * ABI-decode a shared versioned grant payload carried over Axelar GMP.
 */
export function decodeGrantPayload(encoded: `0x${string}`): GrantPayload {
  const [
    version,
    routeHash,
    orderKey,
    settlementRef,
    beneficiary,
    durationSeconds,
  ] = decodeAbiParameters(GRANT_PAYLOAD_ABI_PARAMS, encoded);
  return {
    version,
    routeHash,
    orderKey,
    settlementRef,
    beneficiary: getAddress(beneficiary),
    durationSeconds,
  };
}
