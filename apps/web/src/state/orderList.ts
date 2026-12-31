import { crossChainEscrow, escrow, getEscrowOrder } from "../wallets/escrowClient";
import { loadCrossChainRecords } from "./crossChainStore";
import { TEN_USDC, isPaidInFull, loadLocalEscrowKeys } from "./escrowStore";

/** One order in a list, whichever escrow holds it. */
export interface OrderRow {
  /** Receipt id: esc_… for Stellar payments, xesc_… for other chains. */
  id: string;
  orderKey: string;
  kind: "stellar" | "crosschain";
  status: "held" | "approved" | "refunded";
  buyer: string;
  studio: string;
  /** USDC in escrow, for showing. */
  amount: string;
  /** Less than a pass costs, so it should only ever be sent back. */
  short: boolean;
  paidFrom: string;
  openedAt: number;
  deadline: number;
  resolvedAt: number;
}

export interface OrderList {
  orders: OrderRow[];
  /** Something couldn't be read, so an order may be missing. */
  incomplete: boolean;
}

async function stellarRow(orderKey: string): Promise<OrderRow | null> {
  const o = await getEscrowOrder(orderKey);
  if (!o || !isPaidInFull(o)) return null;
  return {
    id: `esc_${orderKey}`,
    orderKey,
    kind: "stellar",
    status: o.status === "escrowed" ? "held" : o.status,
    buyer: o.beneficiary,
    studio: o.studio,
    amount: "10",
    short: false,
    paidFrom: "Stellar",
    openedAt: o.openedAt,
    deadline: o.approvalDeadline,
    resolvedAt: o.resolvedAt,
  };
}

async function crossChainRow(orderKey: string): Promise<OrderRow | null> {
  const o = await crossChainEscrow.getOrder(orderKey);
  if (!o) return null;
  return {
    id: `xesc_${orderKey}`,
    orderKey,
    kind: "crosschain",
    status: o.status,
    buyer: o.buyer,
    studio: o.studio,
    amount: String(Math.floor(Number(o.amount) / 1e5) / 100 || Number(o.amount) / 1e7),
    short: o.amount < TEN_USDC,
    paidFrom: o.chain?.name ?? "another chain",
    openedAt: o.openedAt,
    deadline: o.deadline,
    resolvedAt: o.resolvedAt,
  };
}

/**
 * Finds a studio's recent orders on both escrows, adds any this browser remembers, and reads each
 * one from the contract. Throws only when nothing at all could be read, so an outage never looks
 * like an empty list.
 */
export async function loadOrders(studio: string, keep: (row: OrderRow) => boolean): Promise<OrderList> {
  const [stellar, crossChain] = await Promise.allSettled([
    escrow.listOrders(studio),
    crossChainEscrow.listOrders(studio),
  ]);
  const found = (r: PromiseSettledResult<string[]>) => (r.status === "fulfilled" ? r.value : []);
  const reads = [
    ...[...new Set([...found(stellar), ...loadLocalEscrowKeys()])].map(stellarRow),
    ...[...new Set([...found(crossChain), ...loadCrossChainRecords().map((r) => r.orderKey)])].map(crossChainRow),
  ];
  const rows = await Promise.allSettled(reads);
  const failed = rows.filter((r) => r.status === "rejected").length;
  const searchFailed = [stellar, crossChain].filter((r) => r.status === "rejected").length;
  if (searchFailed === 2 && failed === rows.length) throw new Error("Can't check right now");

  const orders = rows
    .flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))
    .filter(keep)
    .sort((a, b) => b.openedAt - a.openedAt);
  return { orders, incomplete: failed + searchFailed > 0 };
}
