import { ESCROW_CONTRACT_ID } from "../wallets/escrowClient";

export const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;
export const ESCROW_KEY_HEX_RE = /^[0-9a-f]{64}$/;

export const STELLAR_EXPERT_CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${ESCROW_CONTRACT_ID}`;

export function stellarExpertTxUrl(txHash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(txHash)}`;
}

export function getConfiguredStudioStellarAddress(): {
  address: string | null;
  reason: string | null;
} {
  const raw = (import.meta.env.VITE_STUDIO_STELLAR_ADDRESS ?? "").trim();
  if (!raw) {
    return {
      address: null,
      reason: "Stellar checkout is disabled: VITE_STUDIO_STELLAR_ADDRESS is not set.",
    };
  }
  if (!STELLAR_ADDRESS_RE.test(raw)) {
    return {
      address: null,
      reason:
        "Stellar checkout is disabled: VITE_STUDIO_STELLAR_ADDRESS is not a valid Stellar G-account address.",
    };
  }
  return { address: raw, reason: null };
}

export interface LocalEscrowRecord {
  orderKeyHex: string;
  studio?: string;
  buyer?: string;
  openTxHash?: string;
  resolveTxHash?: string;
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
      createdAt: entry.createdAt ?? existing?.createdAt ?? new Date().toISOString(),
    };
    const next = [merged, ...current.filter((r) => r.orderKeyHex !== entry.orderKeyHex)];
    window.localStorage.setItem(ESCROW_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("grantis-escrow-updated"));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function formatStellarEscrowError(
  err: unknown,
  mode: "payment" | "action" = "payment",
): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const msg = raw.toLowerCase();

  if (
    msg.includes("user rejected") ||
    msg.includes("user declined") ||
    msg.includes("declined") ||
    msg.includes("rejected") ||
    msg.includes("cancel") ||
    msg.includes("denied")
  ) {
    return mode === "payment"
      ? "You cancelled the payment. Nothing was sent."
      : "You cancelled the transaction in your wallet.";
  }

  if (
    msg.includes("account not found") ||
    msg.includes("tx_no_account") ||
    msg.includes("tx_insufficient_balance") ||
    msg.includes("tx_insufficient_fee") ||
    msg.includes("minimum balance") ||
    msg.includes("not funded") ||
    (msg.includes("404") && msg.includes("account"))
  ) {
    return "This wallet needs test XLM first.";
  }

  if (
    msg.includes("trustline") ||
    msg.includes("no_trust") ||
    msg.includes("no trust") ||
    msg.includes("underfunded") ||
    msg.includes("op_underfunded") ||
    msg.includes("op_no_trust") ||
    msg.includes("balance is not sufficient") ||
    msg.includes("insufficient balance") ||
    msg.includes("not within the allowed range") ||
    msg.includes("error(contract, #10)") ||
    msg.includes("error(contract, #13)")
  ) {
    return "Add USDC to this wallet and get 10 test USDC first.";
  }

  return raw.trim() || "Transaction failed.";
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
