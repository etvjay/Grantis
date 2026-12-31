import { SOURCE_CHAINS, type SourceChain } from "@grantis-stellar/sdk/escrow";

/** What a browser remembers about a payment that is still travelling between chains. */
export interface CrossChainRecord {
  orderKey: string;
  chain: SourceChain;
  payTx: string;
  buyer?: string;
  studio?: string;
  refundTx?: string;
  createdAt: string;
}

const STORAGE_KEY = "grantis_crosschain_v1";
export const CROSS_CHAIN_PREFIX = "xesc_";

export function loadCrossChainRecords(): CrossChainRecord[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as CrossChainRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveCrossChainRecord(
  record: Pick<CrossChainRecord, "orderKey"> & Partial<CrossChainRecord>,
): void {
  const all = loadCrossChainRecords();
  const known = all.find((r) => r.orderKey === record.orderKey);
  const merged = { createdAt: new Date().toISOString(), ...known, ...record };
  if (!merged.chain || !merged.payTx) return;
  try {
    const rest = all.filter((r) => r.orderKey !== record.orderKey);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([merged, ...rest].slice(0, 50)));
    window.dispatchEvent(new Event("grantis-escrow-updated"));
  } catch {
    // The receipt link carries the same facts, so losing this only costs convenience.
  }
}

/** The link carries the payment until it lands, so it works on any device from the first second. */
export function crossChainReceiptPath(orderKey: string, chain: SourceChain, payTx: string): string {
  return `/r/${CROSS_CHAIN_PREFIX}${orderKey}?from=${chain}&tx=${payTx}`;
}

export function readPaymentFromLink(search: string): { chain: SourceChain; payTx: string } | null {
  const params = new URLSearchParams(search);
  const chain = params.get("from") ?? "";
  const payTx = params.get("tx") ?? "";
  if (!Object.hasOwn(SOURCE_CHAINS, chain) || !/^0x[0-9a-fA-F]{64}$/.test(payTx)) return null;
  return { chain: chain as SourceChain, payTx };
}
