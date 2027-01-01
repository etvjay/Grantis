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
  /** Wallet that gets the pass. */
  buyer: string;
  /** Wallet that paid, which is usually the same one. Any refund goes here. */
  payer: string;
  studio: string;
  /** USDC in escrow, for showing. */
  amount: string;
  /** Less than a pass costs, so it should only ever be sent back. */
  short: boolean;
  paidFrom: string;
  openedAt: number;
  deadline: number;
  resolvedAt: number;
  /** The buyer's pass, where we looked it up. */
  pass?: { active: boolean; expiresAt: number };
}

export interface OrderList {
  orders: OrderRow[];
  /** Something couldn't be read, so an order may be missing. */
  incomplete: boolean;
}

/** The wallets a buyer may have paid with. */
export interface BuyerWallets {
  stellar: string | null;
  evm: string | null;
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
    payer: o.payer,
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
    payer: o.buyer,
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
 * Searches both escrows, adds any order this browser remembers, and reads each one from its
 * contract. Throws only when nothing at all could be read, so an outage never looks like an
 * empty list.
 */
async function load(
  searches: [stellar: Promise<string[]>, crossChain: Promise<string[]>],
  keep: (row: OrderRow) => boolean,
): Promise<OrderList> {
  const [stellar, crossChain] = await Promise.allSettled(searches);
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

/** Orders waiting for, or answered by, one studio. */
export const loadStudioOrders = (studio: string) =>
  load([escrow.listOrders(studio), crossChainEscrow.listOrders(studio)], (o) => o.studio === studio);

/** What these wallets have paid for, or been given, at any studio, with the pass each approved order gave. */
export async function loadPurchases({ stellar, evm }: BuyerWallets): Promise<OrderList> {
  const wallets = [stellar, evm?.toLowerCase()];
  const list = await load(
    [
      stellar ? escrow.listPurchases(stellar) : Promise.resolve([]),
      evm ? crossChainEscrow.listPurchases(evm) : Promise.resolve([]),
    ],
    (o) => wallets.includes(o.buyer) || wallets.includes(o.payer),
  );
  // The Stellar escrow keeps one pass for a wallet, so one look covers all of its orders.
  const stellarPasses = new Map<string, ReturnType<typeof escrow.getPass>>();
  const stellarPass = (wallet: string) => {
    if (!stellarPasses.has(wallet)) stellarPasses.set(wallet, escrow.getPass(wallet));
    return stellarPasses.get(wallet);
  };
  let unread = false;
  const orders = await Promise.all(
    list.orders.map(async (order) => {
      if (order.status !== "approved") return order;
      try {
        const pass = await (order.kind === "stellar"
          ? stellarPass(order.buyer)
          : crossChainEscrow.getPass(order.studio, order.buyer));
        return { ...order, pass: pass ?? undefined };
      } catch {
        unread = true; // Shown as "can't check", never as active or ended.
        return order;
      }
    }),
  );
  return { orders, incomplete: list.incomplete || unread };
}
