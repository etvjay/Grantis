import { Account, MuxedAccount, StrKey } from "@stellar/stellar-sdk";
import { EVM_USDC_DECIMALS, stellarUnitsToEvmUsdcExact } from "./units.js";

export const CCTP_DOMAIN_AVALANCHE = 1;
export const CCTP_DOMAIN_STELLAR = 27;
export const CCTP_STANDARD_FINALITY_THRESHOLD = 2000;
export const CCTP_FORWARDER_HOOK_VERSION = 0;

/**
 * Decode a Stellar contract strkey (C...) into a 0x-prefixed bytes32 hex string
 * for CCTP EVM `mintRecipient` and `destinationCaller` fields.
 */
export function contractStrkeyToBytes32(strkey: string): `0x${string}` {
  if (!StrKey.isValidContract(strkey)) {
    throw new Error(`Invalid Stellar contract strkey (expected C...): ${strkey}`);
  }
  return `0x${Buffer.from(StrKey.decodeContract(strkey)).toString("hex")}`;
}

/**
 * Encode a raw 32-byte payload (0x-prefixed hex) as a Stellar contract strkey (C...).
 */
export function bytes32ToContractStrkey(hex: `0x${string}`): string {
  const bytes = hexToBytes(hex);
  if (bytes.length !== 32) {
    throw new Error(`Expected 32 bytes for contract ID, got ${bytes.length}`);
  }
  return StrKey.encodeContract(Buffer.from(bytes));
}

/**
 * Derive an M-address from a classic Stellar G-account and a uint64 invoice tag.
 */
export function deriveMuxedAddress(baseAccountG: string, invoiceTag: bigint): string {
  if (!StrKey.isValidEd25519PublicKey(baseAccountG)) {
    throw new Error(`Invalid classic Stellar G-account: ${baseAccountG}`);
  }
  if (invoiceTag < 0n || invoiceTag > 0xffff_ffff_ffff_ffffn) {
    throw new RangeError(`invoiceTag out of uint64 range: ${invoiceTag.toString()}`);
  }
  const base = new Account(baseAccountG, "0");
  const muxed = new MuxedAccount(base, invoiceTag.toString());
  return muxed.accountId();
}

/**
 * Parse a Stellar M-address into its underlying classic G-account and uint64 invoice tag.
 */
export function parseMuxedAddress(muxedStrkey: string): {
  baseAccountG: string;
  invoiceTag: bigint;
} {
  if (!StrKey.isValidMed25519PublicKey(muxedStrkey)) {
    throw new Error(`Invalid Stellar muxed M-address: ${muxedStrkey}`);
  }
  const muxed = MuxedAccount.fromAddress(muxedStrkey, "0");
  return {
    baseAccountG: muxed.baseAccount().accountId(),
    invoiceTag: BigInt(muxed.id()),
  };
}

/**
 * Build Circle CCTP Forwarder hookData for Stellar recipients.
 * Layout:
 *   bytes 0..23 : reserved zeros (magic)
 *   bytes 24..27: uint32 BE hook version (0)
 *   bytes 28..31: uint32 BE length L of forwardRecipient UTF-8 strkey
 *   bytes 32..32+L-1: UTF-8 strkey bytes (G..., M..., or C...)
 *
 * Explicitly rejects W-addresses (Protocol 30) because Circle documents G/M/C only.
 */
export function buildCctpForwarderHookData(
  forwardRecipientStrkey: string,
  version: number = CCTP_FORWARDER_HOOK_VERSION
): `0x${string}` {
  const isValid =
    StrKey.isValidEd25519PublicKey(forwardRecipientStrkey) ||
    StrKey.isValidMed25519PublicKey(forwardRecipientStrkey) ||
    StrKey.isValidContract(forwardRecipientStrkey);

  if (!isValid) {
    throw new Error(
      `Invalid CCTP forwardRecipient "${forwardRecipientStrkey}": expected G..., M..., or C... strkey (W-addresses are not supported in CCTP)`
    );
  }
  if (version !== 0) {
    throw new Error(`Unsupported CCTP forwarder hook version: ${version}`);
  }

  const recipientBytes = Buffer.from(forwardRecipientStrkey, "utf8");
  const hookData = Buffer.alloc(32 + recipientBytes.length);
  hookData.writeUInt32BE(version, 24);
  hookData.writeUInt32BE(recipientBytes.length, 28);
  recipientBytes.copy(hookData, 32);
  return `0x${hookData.toString("hex")}`;
}

export interface ParsedForwarderHookData {
  version: number;
  forwardRecipient: string;
  trailingBytes: `0x${string}`;
}

/**
 * Parse and validate Circle CCTP Forwarder hookData bytes.
 */
export function parseCctpForwarderHookData(
  hookDataHex: `0x${string}`
): ParsedForwarderHookData {
  const buf = Buffer.from(hexToBytes(hookDataHex));
  if (buf.length < 32) {
    throw new Error(`CCTP forwarder hookData too short: ${buf.length} bytes`);
  }
  for (let i = 0; i < 24; i++) {
    if (buf[i] !== 0) {
      throw new Error(`Invalid reserved magic byte at offset ${i}: 0x${buf[i].toString(16)}`);
    }
  }
  const version = buf.readUInt32BE(24);
  if (version !== CCTP_FORWARDER_HOOK_VERSION) {
    throw new Error(`Unsupported CCTP forwarder hook version: ${version}`);
  }
  const len = buf.readUInt32BE(28);
  if (buf.length < 32 + len) {
    throw new Error(
      `CCTP forwarder hookData truncated: declared recipient length ${len}, available ${buf.length - 32}`
    );
  }
  const forwardRecipient = buf.subarray(32, 32 + len).toString("utf8");
  const isValid =
    StrKey.isValidEd25519PublicKey(forwardRecipient) ||
    StrKey.isValidMed25519PublicKey(forwardRecipient) ||
    StrKey.isValidContract(forwardRecipient);
  if (!isValid) {
    throw new Error(`Invalid forwardRecipient inside hookData: "${forwardRecipient}"`);
  }
  const trailing = buf.subarray(32 + len);
  return {
    version,
    forwardRecipient,
    trailingBytes: `0x${trailing.toString("hex")}`,
  };
}

export interface DepositForBurnWithHookParams {
  amount: bigint;
  destinationDomain: number;
  mintRecipient: `0x${string}`;
  burnToken: `0x${string}`;
  destinationCaller: `0x${string}`;
  maxFee: bigint;
  minFinalityThreshold: number;
  hookData: `0x${string}`;
}

/**
 * Prepare EVM `TokenMessengerV2.depositForBurnWithHook` arguments for an invoice.
 * Sets BOTH `mintRecipient` and `destinationCaller` to the Stellar `CctpForwarder` C-address
 * and encodes the invoice M-address in `hookData`.
 */
export function prepareDepositForBurnWithHookParams(input: {
  stellarNetDueUnits: bigint;
  cctpForwarderContractId: string;
  sourceUsdcAddress: `0x${string}`;
  invoiceMuxedAddress: string;
  maxFeeEvmUnits?: bigint;
}): DepositForBurnWithHookParams {
  if (!StrKey.isValidMed25519PublicKey(input.invoiceMuxedAddress)) {
    throw new Error(
      `Expected invoice M-address for forwardRecipient, got: ${input.invoiceMuxedAddress}`
    );
  }
  const forwarderBytes32 = contractStrkeyToBytes32(input.cctpForwarderContractId);
  const netEvmUnits = stellarUnitsToEvmUsdcExact(input.stellarNetDueUnits);
  const maxFee = input.maxFeeEvmUnits ?? 0n;
  const amount = netEvmUnits + maxFee;
  if (EVM_USDC_DECIMALS !== 6) {
    throw new Error("Unexpected EVM USDC decimals");
  }
  return {
    amount,
    destinationDomain: CCTP_DOMAIN_STELLAR,
    mintRecipient: forwarderBytes32,
    burnToken: input.sourceUsdcAddress,
    destinationCaller: forwarderBytes32,
    maxFee,
    minFinalityThreshold: CCTP_STANDARD_FINALITY_THRESHOLD,
    hookData: buildCctpForwarderHookData(input.invoiceMuxedAddress),
  };
}

export interface ParsedCctpV2Message {
  version: number;
  sourceDomain: number;
  destinationDomain: number;
  nonce: `0x${string}`;
  sender: `0x${string}`;
  recipient: `0x${string}`;
  destinationCaller: `0x${string}`;
  minFinalityThreshold: number;
  finalityThresholdExecuted: number;
  burnMessage: {
    version: number;
    burnToken: `0x${string}`;
    mintRecipient: `0x${string}`;
    amount: bigint;
    messageSender: `0x${string}`;
    maxFee: bigint;
    feeExecuted: bigint;
    expirationBlock: bigint;
    hookData: `0x${string}`;
  };
}

/**
 * Parse raw CCTP V2 message hex directly.
 * Required for Stellar transfers because Circle's Iris API returns `null`
 * for address fields in `decodedMessage` / `decodedMessageBody`.
 *
 * CCTP V2 Message header (148 bytes):
 *   0..4     version (u32 BE)
 *   4..8     sourceDomain (u32 BE)
 *   8..12    destinationDomain (u32 BE)
 *   12..44   nonce (bytes32)
 *   44..76   sender (bytes32)
 *   76..108  recipient (bytes32)
 *   108..140 destinationCaller (bytes32)
 *   140..144 minFinalityThreshold (u32 BE)
 *   144..148 finalityThresholdExecuted (u32 BE)
 *   148..    messageBody (BurnMessageV2)
 *
 * BurnMessageV2 (228 bytes + hookData):
 *   0..4     version (u32 BE)
 *   4..36    burnToken (bytes32)
 *   36..68   mintRecipient (bytes32)
 *   68..100  amount (uint256 BE)
 *   100..132 messageSender (bytes32)
 *   132..164 maxFee (uint256 BE)
 *   164..196 feeExecuted (uint256 BE)
 *   196..228 expirationBlock (uint256 BE)
 *   228..    hookData (bytes)
 */
export function parseRawCctpV2Message(messageHex: `0x${string}`): ParsedCctpV2Message {
  const buf = Buffer.from(hexToBytes(messageHex));
  if (buf.length < 148 + 228) {
    throw new Error(`CCTP V2 message too short: ${buf.length} bytes`);
  }
  const readBytes32 = (offset: number): `0x${string}` =>
    `0x${buf.subarray(offset, offset + 32).toString("hex")}`;
  const readUint256 = (offset: number): bigint =>
    BigInt(`0x${buf.subarray(offset, offset + 32).toString("hex")}`);

  const body = 148;
  return {
    version: buf.readUInt32BE(0),
    sourceDomain: buf.readUInt32BE(4),
    destinationDomain: buf.readUInt32BE(8),
    nonce: readBytes32(12),
    sender: readBytes32(44),
    recipient: readBytes32(76),
    destinationCaller: readBytes32(108),
    minFinalityThreshold: buf.readUInt32BE(140),
    finalityThresholdExecuted: buf.readUInt32BE(144),
    burnMessage: {
      version: buf.readUInt32BE(body + 0),
      burnToken: readBytes32(body + 4),
      mintRecipient: readBytes32(body + 36),
      amount: readUint256(body + 68),
      messageSender: readBytes32(body + 100),
      maxFee: readUint256(body + 132),
      feeExecuted: readUint256(body + 164),
      expirationBlock: readUint256(body + 196),
      hookData: `0x${buf.subarray(body + 228).toString("hex")}`,
    },
  };
}

function hexToBytes(hex: `0x${string}`): Uint8Array {
  if (!hex.startsWith("0x")) {
    throw new Error("Expected 0x-prefixed hex string");
  }
  const body = hex.slice(2);
  if (body.length % 2 !== 0) {
    throw new Error("Hex string must have an even length");
  }
  return Uint8Array.from(Buffer.from(body, "hex"));
}
