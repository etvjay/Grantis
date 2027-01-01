import { ESCROW_CONTRACT_ID, type EscrowOrderTxHashes } from "../wallets/escrowClient";
import { STELLAR_ADDRESS_RE, resolveStudioStellarAddress } from "./escrowRules";

export { STELLAR_ADDRESS_RE };
export const ESCROW_KEY_HEX_RE = /^[0-9a-f]{64}$/;

export const STELLAR_EXPERT_CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${ESCROW_CONTRACT_ID}`;

export const KNOWN_ESCROW_TX_HASHES: Readonly<Record<string, EscrowOrderTxHashes>> = {
  "0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e": {
    openTxHash: "fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073",
    approvalTxHash: "8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a",
  },
  de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6: {
    openTxHash: "9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c",
    refundTxHash: "2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc",
  },
};

export function stellarExpertTxUrl(txHash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(txHash)}`;
}

export function getConfiguredStudioStellarAddress(): {
  address: string | null;
  reason: string | null;
  isDefault: boolean;
} {
  return resolveStudioStellarAddress(import.meta.env.VITE_STUDIO_STELLAR_ADDRESS);
}

export {
  DEFAULT_STUDIO_STELLAR_ADDRESS,
  STELLAR_USDC_SAC,
  TEN_USDC,
  formatStellarEscrowError,
  isPaidInFull,
  isValidStudioEscrowOrder,
  isWalletCancellationError,
  resolveStudioStellarAddress,
  validateStudioEscrowOrder,
  type EscrowOrderValidation,
  type ValidatableEscrowOrder,
} from "./escrowRules";

export interface LocalEscrowRecord {
  orderKeyHex: string;
  studio?: string;
  buyer?: string;
  openTxHash?: string;
  resolveTxHash?: string;
  pendingConfirmation?: boolean;
  createdAt: string;
}

const ESCROW_STORAGE_KEY = "grantis_escrow_orders_v1";

export function loadLocalEscrowRecords(): LocalEscrowRecord[] {
  try {
    const raw = window.localStorage.getItem(ESCROW_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalEscrowRecord =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof (item as LocalEscrowRecord).orderKeyHex === "string" &&
            ESCROW_KEY_HEX_RE.test((item as LocalEscrowRecord).orderKeyHex),
        ),
    );
  } catch {
    return [];
  }
}

export function loadLocalEscrowKeys(): string[] {
  return [...new Set(loadLocalEscrowRecords().map((r) => r.orderKeyHex))];
}

export function getLocalEscrowRecord(orderKeyHex: string): LocalEscrowRecord | null {
  return loadLocalEscrowRecords().find((r) => r.orderKeyHex === orderKeyHex) ?? null;
}

export function saveLocalEscrowRecord(
  entry: Partial<LocalEscrowRecord> & { orderKeyHex: string },
): void {
  if (!ESCROW_KEY_HEX_RE.test(entry.orderKeyHex)) return;
  try {
    const current = loadLocalEscrowRecords();
    const existing = current.find((r) => r.orderKeyHex === entry.orderKeyHex);
    const merged: LocalEscrowRecord = {
      orderKeyHex: entry.orderKeyHex,
      studio: entry.studio ?? existing?.studio,
      buyer: entry.buyer ?? existing?.buyer,
      openTxHash: entry.openTxHash ?? existing?.openTxHash,
      resolveTxHash: entry.resolveTxHash ?? existing?.resolveTxHash,
      pendingConfirmation:
        entry.pendingConfirmation !== undefined
          ? entry.pendingConfirmation
          : existing?.pendingConfirmation,
      createdAt: entry.createdAt ?? existing?.createdAt ?? new Date().toISOString(),
    };
    const next = [merged, ...current.filter((r) => r.orderKeyHex !== entry.orderKeyHex)];
    window.localStorage.setItem(ESCROW_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("grantis-escrow-updated"));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function removeLocalEscrowRecord(orderKeyHex: string): void {
  if (!ESCROW_KEY_HEX_RE.test(orderKeyHex)) return;
  try {
    const current = loadLocalEscrowRecords();
    const next = current.filter((r) => r.orderKeyHex !== orderKeyHex);
    if (next.length === current.length) return;
    window.localStorage.setItem(ESCROW_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("grantis-escrow-updated"));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function formatUtcDateTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function formatUtcDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
