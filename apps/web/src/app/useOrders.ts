import { useCallback, useEffect, useRef, useState } from "react";
import { loadPurchases, loadStudioOrders, type OrderRow } from "../state/orderList";
import { loadDemoOrders, type DemoOrder } from "../state/demoOrders";
import type { Side } from "./orderText";

export interface OrdersState {
  orders: OrderRow[];
  phase: "loading" | "ready" | "failed";
  /** Something couldn't be read, so an order may be missing. */
  incomplete: boolean;
  readAt: number | null;
  refresh: () => Promise<void>;
  /** Show the result of an action before the next read catches up. */
  settle: (id: string, status: "approved" | "refunded") => void;
}

const REFRESH_MS = 20_000;
const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Real orders, read from Stellar and kept fresh while the page is on screen. */
export function useOrders(side: Side, wallets: { stellar: string | null; evm: string | null }): OrdersState {
  const { stellar, evm } = wallets;
  const who = side === "studio" ? stellar : [stellar, evm].filter(Boolean).join() || null;
  const [state, setState] = useState<Omit<OrdersState, "refresh" | "settle">>({
    orders: [],
    phase: "loading",
    incomplete: false,
    readAt: null,
  });
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++turn.current;
    if (!who) return;
    try {
      const { orders, incomplete } = await (side === "studio"
        ? loadStudioOrders(who)
        : loadPurchases({ stellar, evm }));
      if (mine === turn.current) setState({ orders, incomplete, phase: "ready", readAt: nowSeconds() });
    } catch {
      // Keep what we last saw on screen, and say it may be old. Never show an outage as "no orders".
      if (mine === turn.current) {
        setState((s) => (s.readAt ? { ...s, incomplete: true } : { ...s, phase: "failed" }));
      }
    }
  }, [side, who, stellar, evm]);

  useEffect(() => {
    setState({ orders: [], phase: "loading", incomplete: false, readAt: null });
    void refresh();
    const soon = () => void refresh();
    const timer = window.setInterval(() => document.visibilityState === "visible" && soon(), REFRESH_MS);
    window.addEventListener("storage", soon);
    window.addEventListener("grantis-escrow-updated", soon);
    return () => {
      turn.current++; // Whatever is still on its way belongs to another wallet now.
      window.clearInterval(timer);
      window.removeEventListener("storage", soon);
      window.removeEventListener("grantis-escrow-updated", soon);
    };
  }, [refresh]);

  const settle = useCallback((id: string, status: "approved" | "refunded") => {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => (o.id === id ? { ...o, status, resolvedAt: nowSeconds() } : o)),
    }));
  }, []);

  return { ...state, refresh, settle };
}

const HOUR = 3600;

function sampleRow(o: DemoOrder, index: number, start: number): OrderRow {
  const active = o.status === "active";
  const refunded = o.status === "declined";
  const deadline = start + (19 + 4 * index) * HOUR;
  return {
    id: o.orderId,
    orderKey: o.orderId,
    kind: "crosschain",
    status: active ? "approved" : refunded ? "refunded" : "held",
    buyer: o.buyerWallet.replace("...", "…").toLowerCase(),
    payer: o.buyerWallet.replace("...", "…").toLowerCase(),
    studio: "@studio",
    amount: "10",
    short: false,
    paidFrom: o.sourceChainLabel ?? "Base Sepolia",
    openedAt: deadline - 24 * HOUR,
    deadline,
    resolvedAt: active || refunded ? start : 0,
    pass: active ? { active: true, expiresAt: start + 720 * HOUR } : undefined,
  };
}

/** Made-up orders kept in this browser, so anyone can press the buttons. */
export function useSampleOrders(): OrderRow[] {
  const start = useRef(nowSeconds());
  const read = () => loadDemoOrders().map((o, i) => sampleRow(o, i, start.current));
  const [orders, setOrders] = useState(read);
  useEffect(() => {
    const sync = () => setOrders(read());
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-orders-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-orders-updated", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return orders;
}
