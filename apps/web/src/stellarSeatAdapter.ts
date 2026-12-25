/**
 * Separate Stellar Testnet seat adapter (kept isolated from the Fuji pass reader).
 * Implements reload-safe order/tx persistence and direct Soroban RPC `getTransaction` confirmation.
 */

export const STELLAR_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const PENDING_TX_MESSAGE = "Still checking. Don't pay again.";

const STORAGE_KEY = "grantis_pending_stellar_seat_tx";

export interface PersistedSeatTx {
  orderId: string;
  txHash: string;
  contractId: string;
  submittedAt: string;
}

export function persistSeatTx(entry: PersistedSeatTx): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota / SSR errors
  }
}

export function loadPersistedSeatTx(): PersistedSeatTx | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedSeatTx;
  } catch {
    return null;
  }
}

export function clearPersistedSeatTx(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export type TxCheckResult =
  | { status: "SUCCESS"; ledger: number; txHash: string }
  | { status: "FAILED"; txHash: string }
  | { status: "NOT_FOUND"; message: string };

export async function confirmStellarTransaction(
  txHash: string,
  rpcUrl: string = STELLAR_TESTNET_RPC_URL
): Promise<TxCheckResult> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: { hash: txHash },
    }),
  });
  if (!res.ok) {
    return { status: "NOT_FOUND", message: PENDING_TX_MESSAGE };
  }
  const data = (await res.json()) as {
    result?: { status?: string; ledger?: number };
  };
  const st = data.result?.status;
  if (st === "SUCCESS") {
    return {
      status: "SUCCESS",
      ledger: data.result?.ledger ?? 0,
      txHash,
    };
  }
  if (st === "FAILED") {
    return { status: "FAILED", txHash };
  }
  return { status: "NOT_FOUND", message: PENDING_TX_MESSAGE };
}
