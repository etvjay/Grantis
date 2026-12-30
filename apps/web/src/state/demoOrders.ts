/**
 * Local cross-tab demo order store for static previews and zero-wallet judge walkthroughs.
 * Every order created here is explicitly labeled "Demo data · no transaction sent".
 */

export type DemoOrderStatus =
  | "confirming"
  | "paid_awaiting_approval"
  | "approved_delivering"
  | "active"
  | "declined"
  | "unavailable_503";

export interface DemoOrder {
  orderId: string;
  handle: string;
  buyerWallet: string;
  sourceChainKey: "fuji" | "ethereum-sepolia" | "base-sepolia";
  sourceChainLabel?: string;
  sourceChainId?: number;
  amountUsdc: string;
  stellarAmountUsdc: string;
  status: DemoOrderStatus;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  note?: string;
  stellarTxUrl?: string;
  approvalTxUrl?: string;
  fujiTxUrl?: string;
}

const STORAGE_KEY = "grantis_demo_orders_v1";

const STELLAR_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e";
const STELLAR_APPROVAL_URL =
  "https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00";

export const SEEDED_ORDERS: readonly DemoOrder[] = [
  {
    orderId: "gr_pending_01",
    handle: "studio",
    buyerWallet: "0x71C9...4F2A",
    sourceChainKey: "base-sepolia",
    sourceChainLabel: "Base Sepolia",
    sourceChainId: 84532,
    amountUsdc: "10.000000",
    stellarAmountUsdc: "10.0000000",
    status: "paid_awaiting_approval",
    createdAt: "2026-12-26T18:10:00Z",
    updatedAt: "2026-12-26T18:12:00Z",
    isDemo: true,
    note: "Sample testnet receipt. Payment does not activate access.",
    stellarTxUrl: STELLAR_SETTLEMENT_URL,
  },
  {
    orderId: "gr_active_02",
    handle: "studio",
    buyerWallet: "0xA92B...19E4",
    sourceChainKey: "ethereum-sepolia",
    sourceChainLabel: "Ethereum Sepolia",
    sourceChainId: 11155111,
    amountUsdc: "10.000000",
    stellarAmountUsdc: "10.0000000",
    status: "active",
    createdAt: "2026-12-25T14:20:00Z",
    updatedAt: "2026-12-25T14:28:00Z",
    isDemo: true,
    note: "Seeded active pass example (+30 days on Avalanche Fuji).",
    stellarTxUrl: STELLAR_SETTLEMENT_URL,
    fujiTxUrl: STELLAR_APPROVAL_URL,
  },
];

export const CHAIN_META: Record<
  DemoOrder["sourceChainKey"],
  { label: string; chainId: number; gasAsset: string }
> = {
  "base-sepolia": { label: "Base Sepolia", chainId: 84532, gasAsset: "test ETH" },
  fuji: { label: "Avalanche Fuji", chainId: 43113, gasAsset: "test AVAX" },
  "ethereum-sepolia": { label: "Ethereum Sepolia", chainId: 11155111, gasAsset: "test ETH" },
};

export function loadDemoOrders(): DemoOrder[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...SEEDED_ORDERS];
    const parsed = JSON.parse(raw) as DemoOrder[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [...SEEDED_ORDERS];
    return parsed;
  } catch {
    return [...SEEDED_ORDERS];
  }
}

export function saveDemoOrders(orders: DemoOrder[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    window.dispatchEvent(new Event("grantis-orders-updated"));
  } catch {
    // Ignore storage quota issues.
  }
}

export function createSimulatedOrder(params: {
  handle: string;
  buyerWallet: string;
  sourceChainKey: DemoOrder["sourceChainKey"];
}): DemoOrder {
  const meta = CHAIN_META[params.sourceChainKey];
  const suffix = Math.random().toString(36).slice(2, 8);
  const now = new Date().toISOString();
  const order: DemoOrder = {
    orderId: `gr_${suffix}`,
    handle: params.handle,
    buyerWallet: params.buyerWallet || "0xDEMO...0001",
    sourceChainKey: params.sourceChainKey,
    sourceChainLabel: meta.label,
    sourceChainId: meta.chainId,
    amountUsdc: "10.000000",
    stellarAmountUsdc: "10.0000000",
    status: "paid_awaiting_approval",
    createdAt: now,
    updatedAt: now,
    isDemo: true,
    note: "Simulated local order · no transaction sent.",
  };
  const existing = loadDemoOrders();
  saveDemoOrders([order, ...existing]);
  return order;
}

export function updateDemoOrderStatus(orderId: string, status: DemoOrderStatus) {
  const orders = loadDemoOrders();
  const next = orders.map((o) =>
    o.orderId === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o,
  );
  saveDemoOrders(next);
}

export function resetDemoOrders() {
  saveDemoOrders([...SEEDED_ORDERS]);
}

export function findDemoOrder(orderId: string): DemoOrder | null {
  return loadDemoOrders().find((o) => o.orderId === orderId) ?? null;
}

export function statusHeadline(status: DemoOrderStatus): string {
  switch (status) {
    case "confirming":
      return "Confirming payment";
    case "paid_awaiting_approval":
      return "Paid · awaiting approval";
    case "approved_delivering":
      return "Approved · delivering pass";
    case "active":
      return "Access active";
    case "declined":
      return "Declined · refund pending";
    case "unavailable_503":
      return "Access status unavailable (HTTP 503)";
  }
}

export function statusBadgeKey(
  status: DemoOrderStatus,
): "settled" | "waiting" | "active" | "closed" {
  switch (status) {
    case "confirming":
    case "approved_delivering":
      return "settled";
    case "paid_awaiting_approval":
      return "waiting";
    case "active":
      return "active";
    case "declined":
    case "unavailable_503":
      return "closed";
  }
}
