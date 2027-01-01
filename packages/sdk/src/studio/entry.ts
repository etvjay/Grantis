import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { fromHex, toHex } from "../escrow/soroban.js";

/** What a phone shows at the door. It's only good for two minutes, and only once. */
export interface EntryCode {
  orderId: number;
  /** When the code was made, in Unix seconds. */
  time: number;
  /** 64 bytes, hex. */
  signature: string;
}

const PREFIX = "grantis entry";
/** Digits and letters without I, L, O and U, which are easy to misread. */
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** An order's number as eight letters and digits, the way people see it: "K7QF3M2A". */
export function orderCode(orderId: number): string {
  let code = "";
  for (let rest = BigInt(orderId), i = 0; i < 8; i++, rest >>= 5n) code = LETTERS[Number(rest & 31n)] + code;
  return code;
}

/** The number behind a code, or null if it isn't one. Forgives small letters, spaces and dashes. */
export function orderNumber(code: string): number | null {
  const clean = code.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (clean.length !== 8 || [...clean].some((c) => !LETTERS.includes(c))) return null;
  const number = Number([...clean].reduce((n, c) => (n << 5n) | BigInt(LETTERS.indexOf(c)), 0n));
  return number || null;
}

/** The Stellar SDK asks for Node's Buffer, which browsers don't have, but takes any bytes. */
const bytes = (value: Uint8Array) => value as unknown as Buffer;

/** The exact bytes a device signs: a label, this contract, the order and the time. */
export function entryMessage(contractId: string, orderId: number, time: number): Uint8Array {
  const label = new TextEncoder().encode(PREFIX);
  const message = new Uint8Array(label.length + 32 + 8 + 8);
  message.set(label);
  message.set(StrKey.decodeContract(contractId), label.length);
  const numbers = new DataView(message.buffer, label.length + 32);
  numbers.setBigUint64(0, BigInt(orderId));
  numbers.setBigUint64(8, BigInt(time));
  return message;
}

/** A new key for one device. Keep the secret on that device, and put the public half on the ID. */
export function createEntryKey(): { secret: string; publicKey: string } {
  const pair = Keypair.random();
  return { secret: pair.secret(), publicKey: toHex(pair.rawPublicKey()) };
}

export const entryKeyOf = (secret: string): string => toHex(Keypair.fromSecret(secret).rawPublicKey());

/** Makes the text that goes in the QR code. Make a new one every few seconds. */
export function makeEntryCode(
  secret: string,
  contractId: string,
  orderId: number,
  time = Math.floor(Date.now() / 1000),
): string {
  const signature = Keypair.fromSecret(secret).sign(bytes(entryMessage(contractId, orderId, time)));
  const text = btoa(String.fromCharCode(...signature))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `G1.${orderCode(orderId)}.${time}.${text}`;
}

/** Reads a scanned code. Returns null if it isn't one of ours. */
export function readEntryCode(text: string): EntryCode | null {
  const match = /G1\.([0-9A-Z]{8})\.(\d{10})\.([\w-]{86})$/.exec(text.trim());
  const orderId = match && orderNumber(match[1]);
  if (!match || !orderId) return null;
  const raw = atob(match[3].replace(/-/g, "+").replace(/_/g, "/"));
  return {
    orderId,
    time: Number(match[2]),
    signature: toHex(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
  };
}

/** Was this code made by the device that belongs to the ID? */
export function verifyEntryCode(code: EntryCode, contractId: string, entryKey: string): boolean {
  try {
    const pair = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(bytes(fromHex(entryKey))));
    return pair.verify(bytes(entryMessage(contractId, code.orderId, code.time)), bytes(fromHex(code.signature)));
  } catch {
    return false;
  }
}
