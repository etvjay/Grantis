import { useCallback, useEffect, useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CheckIcon,
  CopyIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  ReceiptIcon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import {
  loadDemoOrders,
  resetDemoOrders,
  statusBadgeKey,
  statusHeadline,
  updateDemoOrderStatus,
  type DemoOrder,
} from "../state/demoOrders";
import { RouteBreadcrumbs, WorkspaceHeader } from "../components/AppHeader";
import { TestMoney } from "../components/TestMoney";
import { Link } from "../routing/router";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import {
  approveEscrowOrder,
  crossChainSignedBy,
  declineEscrowOrder,
  getEscrowPass,
} from "../wallets/escrowClient";
import type { FreighterSession } from "../wallets/freighterWallet";
import {
  formatStellarEscrowError,
  formatUtcDateTime,
  getConfiguredStudioStellarAddress,
  saveLocalEscrowRecord,
} from "../state/escrowStore";
import { loadOrders, type OrderRow } from "../state/orderList";
import { saveCrossChainRecord } from "../state/crossChainStore";

interface WorkspaceProps {
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  connectedChainLabel: string | null;
  freighterAddress: string | null;
  freighterSession?: FreighterSession | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

function buyerLabel(order: OrderRow): string {
  if (order.status === "held") return "Paid, waiting for approval";
  if (order.status === "approved") return "Approved, you can enter";
  return order.resolvedAt > order.deadline ? "Expired, money returned" : "Declined, money returned";
}

function studioLabel(order: OrderRow): string {
  if (order.status === "held") {
    if (Date.now() / 1000 > order.deadline) return "Ran out of time";
    return order.short ? "Underpaid. Send it back" : "Waiting for you";
  }
  if (order.status === "approved") return "Approved";
  return order.resolvedAt > order.deadline ? "Expired, refunded" : "Declined, refunded";
}

function badge(order: OrderRow): "waiting" | "active" | "closed" {
  if (order.status === "approved") return "active";
  return order.status === "held" ? "waiting" : "closed";
}

const orderIcon = (order: OrderRow) =>
  order.status === "approved"
    ? IdentificationBadgeIcon
    : order.status === "held"
      ? HourglassIcon
      : WarningOctagonIcon;

const shortOrder = (order: OrderRow) => `${order.id.slice(0, 14)}…${order.id.slice(-6)}`;

function shortAddr(addr: string): string {
  return addr.length > 14 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

function useSyncedOrders() {
  const [orders, setOrders] = useState<DemoOrder[]>(() => loadDemoOrders());
  useEffect(() => {
    const sync = () => setOrders(loadDemoOrders());
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-orders-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-orders-updated", sync);
    };
  }, []);
  return orders;
}

export function BuyerTicketsPage(props: WorkspaceProps) {
  const sampleOrders = useSyncedOrders();
  const samplePending = sampleOrders.filter(
    (o) => o.status === "paid_awaiting_approval" || o.status === "confirming",
  );
  const sampleActive = sampleOrders.filter((o) => o.status === "active");
  const studioConfig = getConfiguredStudioStellarAddress();

  const [realOrders, setRealOrders] = useState<OrderRow[]>([]);
  const [realPass, setRealPass] = useState<{ active: boolean; expiresAt: number } | null>(null);
  const [loadingReal, setLoadingReal] = useState(false);
  const [realError, setRealError] = useState<string | null>(null);
  const wallets = [props.freighterAddress, props.connectedWallet?.toLowerCase()].filter(
    (w): w is string => Boolean(w),
  );
  const walletKey = wallets.join();

  const loadBuyerOrders = useCallback(async () => {
    const mine = walletKey.split(",").filter(Boolean);
    setRealError(null);
    if (!mine.length || !studioConfig.address) {
      setRealOrders([]);
      setRealPass(null);
      return;
    }
    setLoadingReal(true);
    try {
      const { orders, incomplete } = await loadOrders(studioConfig.address, (o) => mine.includes(o.buyer));
      const stellarPass = orders.some((o) => o.kind === "stellar" && o.status === "approved");
      setRealPass(stellarPass ? await getEscrowPass(mine[0]).catch(() => null) : null);
      setRealOrders(orders);
      setRealError(incomplete ? "Some orders couldn’t be read just now, so this list may be missing one." : null);
    } catch {
      setRealOrders([]);
      setRealPass(null);
      setRealError("Can't check right now");
    } finally {
      setLoadingReal(false);
    }
  }, [studioConfig.address, walletKey]);

  useEffect(() => {
    void loadBuyerOrders();
    const sync = () => {
      void loadBuyerOrders();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-escrow-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-escrow-updated", sync);
    };
  }, [loadBuyerOrders]);

  return (
    <div className="gr-app-shell">
      <WorkspaceHeader workspace="tickets" {...props} />
      <main className="gr-app-inner">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "My tickets" },
          ]}
          backTo="/"
          backLabel="Back to Grantis"
          onNavigate={props.onNavigate}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
          <div>
            <span className="gr-eyebrow">Buyer workspace</span>
            <h1 className="gr-display gr-display-md" style={{ marginTop: 6 }}>My tickets</h1>
          </div>
          <Link to="/@studio" onNavigate={props.onNavigate} className="gr-btn-copper">
            Pay @studio pass
          </Link>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>
              Real orders
            </h2>
            {wallets.length > 0 && studioConfig.address && (
              <button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "5px 10px", fontSize: 12.5 }}
                onClick={() => void loadBuyerOrders()}
                disabled={loadingReal}
              >
                <ArrowsClockwiseIcon size={14} aria-hidden="true" />
                {loadingReal ? "Refreshing…" : "Refresh"}
              </button>
            )}
          </div>

          {!studioConfig.address ? (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                border: "1px solid #8a4b3f",
                background: "#1c1311",
                color: "#f4cfc5",
                fontSize: 13,
              }}
            >
              <strong>Can&rsquo;t check right now.</strong> {studioConfig.reason}
            </div>
          ) : wallets.length === 0 ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
                Connect the wallet you paid with to see your orders and passes.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="gr-btn-copper" onClick={props.onConnectFreighter}>
                  Stellar wallet
                </button>
                <button type="button" className="gr-btn-ghost" onClick={props.onConnectEvm}>
                  EVM wallet
                </button>
              </div>
            </div>
          ) : loadingReal && realOrders.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              Checking Stellar Testnet for your orders…
            </p>
          ) : realError && realOrders.length === 0 ? (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                border: "1px solid #8a4b3f",
                background: "#1c1311",
                color: "#f4cfc5",
                fontSize: 13,
              }}
            >
              {realError}
            </div>
          ) : realOrders.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              No orders found for <span className="gr-mono">{wallets.map(shortAddr).join(" or ")}</span>.
            </p>
          ) : (
            <>
              {realError && (
                <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "#e8b4a0" }}>
                  {realError}
                </p>
              )}
              {realPass && realPass.expiresAt > 0 && (
                <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--ink-muted)" }}>
                  Stellar pass status:{" "}
                  <strong style={{ color: "var(--ink)" }}>
                    {realPass.active ? "Active" : "Expired"}
                  </strong>{" "}
                  ({realPass.active ? "expires" : "expired"} {formatUtcDateTime(realPass.expiresAt)} UTC)
                </p>
              )}
              {realOrders.map((o) => {
                const Icon = orderIcon(o);
                return (
                  <div key={o.id} className="gr-aud-row">
                    <div>
                      <div className="gr-mono" style={{ fontSize: 13 }}>{shortOrder(o)}</div>
                      <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                        {o.amount} USDC from {o.paidFrom} · Studio {shortAddr(o.studio)}
                      </div>
                    </div>
                    <div>
                      <span className="gr-state" data-state={badge(o)}>
                        <Icon size={15} aria-hidden="true" />
                        {buyerLabel(o)}
                      </span>
                    </div>
                    <Link to={`/r/${o.id}`} onNavigate={props.onNavigate} className="gr-inline-link">
                      Open receipt <ArrowRightIcon size={13} aria-hidden="true" />
                    </Link>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <h2 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 500, color: "var(--ink-muted)" }}>
          Sample orders (no real money)
        </h2>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 18 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14.5, fontWeight: 500 }}>
            Pending approval ({samplePending.length})
          </h3>
          {samplePending.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              No sample pending tickets.
            </p>
          ) : (
            samplePending.map((o) => (
              <div key={o.orderId} className="gr-aud-row">
                <div>
                  <div className="gr-mono" style={{ fontSize: 13 }}>{o.orderId}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>@{o.handle} · {o.sourceChainLabel}</div>
                </div>
                <div>
                  <span className="gr-state" data-state={statusBadgeKey(o.status)}>
                    <HourglassIcon size={15} aria-hidden="true" />
                    {statusHeadline(o.status)}
                  </span>
                </div>
                <Link to={`/r/${o.orderId}`} onNavigate={props.onNavigate} className="gr-inline-link">
                  Open receipt <ArrowRightIcon size={13} aria-hidden="true" />
                </Link>
              </div>
            ))
          )}
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14.5, fontWeight: 500 }}>
            Active passes ({sampleActive.length})
          </h3>
          {sampleActive.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              No sample active passes.
            </p>
          ) : (
            sampleActive.map((o) => (
              <div key={o.orderId} className="gr-aud-row">
                <div>
                  <div className="gr-mono" style={{ fontSize: 13 }}>{o.orderId}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>@{o.handle} · Avalanche Fuji (+30d)</div>
                </div>
                <div>
                  <span className="gr-state" data-state="active">
                    <IdentificationBadgeIcon size={16} aria-hidden="true" />
                    Access active
                  </span>
                </div>
                <Link to={`/r/${o.orderId}`} onNavigate={props.onNavigate} className="gr-inline-link">
                  Open receipt <ArrowRightIcon size={13} aria-hidden="true" />
                </Link>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}

export function StudioQueuePage(props: WorkspaceProps) {
  const sampleOrders = useSyncedOrders();
  // The queue belongs to whichever Stellar wallet is connected. Any wallet can be a test studio.
  const studio = props.freighterAddress;
  const isOfficial = studio !== null && studio === getConfiguredStudioStellarAddress().address;

  const [copiedLink, setCopiedLink] = useState(false);
  const [realOrders, setRealOrders] = useState<OrderRow[]>([]);
  const [loadingReal, setLoadingReal] = useState(false);
  const [realError, setRealError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  const loadRealOrders = useCallback(async () => {
    setRealError(null);
    if (!studio) return setRealOrders([]);
    setLoadingReal(true);
    try {
      const { orders, incomplete } = await loadOrders(studio, (o) => o.studio === studio);
      setRealOrders(orders);
      setRealError(incomplete ? "Some orders couldn’t be read just now, so this list may be missing one." : null);
    } catch {
      setRealOrders([]);
      setRealError("Can't check right now");
    } finally {
      setLoadingReal(false);
    }
  }, [studio]);

  useEffect(() => {
    void loadRealOrders();
    const sync = () => {
      void loadRealOrders();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-escrow-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-escrow-updated", sync);
    };
  }, [loadRealOrders]);

  async function handleStudioAction(order: OrderRow, kind: "approve" | "decline") {
    setActionError(null);
    setActionStatus(null);
    if (!studio) return;
    if (props.freighterSession && !props.freighterSession.isTestnet) {
      setActionError("Switch your Stellar wallet to Testnet before approving or declining orders.");
      return;
    }

    setBusyKey(order.id);
    setActionStatus("Waiting for wallet…");
    try {
      if (order.kind === "crosschain") {
        const client = crossChainSignedBy(studio);
        const { txHash } = await client[kind](order.orderKey);
        if (kind === "decline") saveCrossChainRecord({ orderKey: order.orderKey, refundTx: txHash });
      } else {
        const act = kind === "approve" ? approveEscrowOrder : declineEscrowOrder;
        saveLocalEscrowRecord({
          orderKeyHex: order.orderKey,
          resolveTxHash: await act(order.orderKey, studio),
        });
      }
      setActionStatus(null);
      await loadRealOrders();
    } catch (e) {
      setActionStatus(null);
      setActionError(formatStellarEscrowError(e, "action"));
    } finally {
      setBusyKey(null);
    }
  }

  const checkoutPath = studio && !isOfficial ? `/@studio?studio=${studio}` : "/@studio";

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${checkoutPath}`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <div className="gr-app-shell">
      <WorkspaceHeader workspace="studio" activeSection="queue" {...props} />
      <main className="gr-app-inner">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "Studio", to: "/app/studio" },
            { label: "Queue" },
          ]}
          backTo="/"
          backLabel="Back to Grantis"
          onNavigate={props.onNavigate}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
          <div>
            <span className="gr-eyebrow gr-eyebrow-copper">
              Studio workspace · {studio && !isOfficial ? "test studio" : "@studio"}
            </span>
            <h1 className="gr-display gr-display-md" style={{ marginTop: 6 }}>Approval queue</h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="gr-btn-copper" onClick={copyShareLink}>
              {copiedLink ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
              {copiedLink ? "Copied" : "Copy checkout link"}
            </button>
          </div>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>
              Real orders
            </h2>
            {studio && (
              <button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "5px 10px", fontSize: 12.5 }}
                onClick={() => void loadRealOrders()}
                disabled={loadingReal || Boolean(busyKey)}
              >
                <ArrowsClockwiseIcon size={14} aria-hidden="true" />
                {loadingReal ? "Refreshing…" : "Refresh"}
              </button>
            )}
          </div>

          {!studio ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink)", maxWidth: "52ch" }}>
                Connect a Stellar wallet to see orders waiting for its answer. Just trying it? Any
                testnet wallet can be a studio: connect one here, then pay it from another.
              </p>
              <button type="button" className="gr-btn-copper" onClick={props.onConnectFreighter}>
                Connect Stellar wallet
              </button>
            </div>
          ) : (
            <>
              {actionStatus && (
                <div
                  role="status"
                  style={{
                    marginBottom: 12,
                    padding: "10px 12px",
                    border: "1px solid #39362e",
                    background: "#151411",
                    color: "#e8d2ad",
                    fontSize: 13,
                  }}
                >
                  {actionStatus}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  style={{
                    marginBottom: 12,
                    padding: "10px 12px",
                    border: "1px solid #8a4b3f",
                    background: "#1c1311",
                    color: "#f4cfc5",
                    fontSize: 13,
                  }}
                >
                  {actionError}
                </div>
              )}

              {props.freighterSession?.isTestnet && <TestMoney address={studio} needs="to-receive" />}
              {!isOfficial && (
                <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--ink-muted)" }}>
                  <strong style={{ color: "var(--ink)" }}>You&rsquo;re a test studio.</strong> This wallet
                  isn&rsquo;t the official @studio, but you can approve or decline anything paid to it.{" "}
                  <Link to={checkoutPath} onNavigate={props.onNavigate} className="gr-inline-link">
                    Open your checkout
                  </Link>{" "}
                  and pay from a different wallet.
                </p>
              )}

              {loadingReal && realOrders.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
                  Checking Stellar for your orders…
                </p>
              ) : realError && realOrders.length === 0 ? (
                <div
                  role="alert"
                  style={{
                    padding: "10px 12px",
                    border: "1px solid #8a4b3f",
                    background: "#1c1311",
                    color: "#f4cfc5",
                    fontSize: 13,
                  }}
                >
                  {realError}
                </div>
              ) : realOrders.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
                  No orders for <span className="gr-mono">{shortAddr(studio)}</span> in the last day.
                </p>
              ) : (
                <>
                  {realError && (
                    <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "#e8b4a0" }}>
                      {realError}
                    </p>
                  )}
                  {realOrders.map((o) => {
                    const isBusy = busyKey === o.id;
                    const Icon = orderIcon(o);
                    const canDecide = o.status === "held" && Date.now() / 1000 <= o.deadline;
                    return (
                      <div key={o.id} className="gr-aud-row gr-queue-row">
                        <div className="gr-queue-details">
                          <div className="gr-mono" style={{ fontSize: 13.5 }}>{shortOrder(o)}</div>
                          <div style={{ fontSize: 12.5, color: "var(--ink-muted)", wordBreak: "break-word" }}>
                            {o.amount} USDC from {o.paidFrom} · Buyer {shortAddr(o.buyer)}
                          </div>
                        </div>
                        <div className="gr-queue-status">
                          <span className="gr-state" data-state={badge(o)}>
                            <Icon size={15} aria-hidden="true" />
                            {studioLabel(o)}
                          </span>
                        </div>
                        <div className="gr-queue-actions">
                          {canDecide && (
                            <>
                              {!o.short && (
                                <button
                                  type="button"
                                  className="gr-btn-copper"
                                  style={{ padding: "6px 12px", fontSize: 12.5 }}
                                  disabled={Boolean(busyKey)}
                                  onClick={() => void handleStudioAction(o, "approve")}
                                >
                                  {isBusy ? "Waiting for wallet…" : "Approve"}
                                </button>
                              )}
                              <button
                                type="button"
                                className="gr-btn-ghost"
                                style={{ padding: "6px 10px", fontSize: 12.5 }}
                                disabled={Boolean(busyKey)}
                                onClick={() => void handleStudioAction(o, "decline")}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          <Link
                            to={`/r/${o.id}`}
                            onNavigate={props.onNavigate}
                            className="gr-btn-ghost"
                            style={{ padding: "6px 10px", fontSize: 12.5 }}
                          >
                            Receipt
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 500, color: "var(--ink-muted)" }}>
              Sample orders (no real money)
            </h2>
            <button type="button" className="gr-btn-ghost" style={{ padding: "5px 10px", fontSize: 12.5 }} onClick={resetDemoOrders}>
              <ArrowCounterClockwiseIcon size={14} />
              Reset demo
            </button>
          </div>
          {sampleOrders.map((o) => (
            <div key={o.orderId} className="gr-aud-row gr-queue-row">
              <div className="gr-queue-details">
                <div className="gr-mono" style={{ fontSize: 13.5 }}>{o.orderId}</div>
                <div style={{ fontSize: 12.5, color: "var(--ink-muted)", wordBreak: "break-word" }}>
                  10 USDC from {o.sourceChainLabel} → Fuji {o.buyerWallet}
                </div>
              </div>
              <div className="gr-queue-status">
                <span className="gr-state" data-state={statusBadgeKey(o.status)}>
                  <ReceiptIcon size={15} aria-hidden="true" />
                  {statusHeadline(o.status)}
                </span>
              </div>
              <div className="gr-queue-actions">
                {o.status === "paid_awaiting_approval" && (
                  <>
                    <button
                      type="button"
                      className="gr-btn-copper"
                      style={{ padding: "6px 12px", fontSize: 12.5 }}
                      onClick={() => updateDemoOrderStatus(o.orderId, "active")}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="gr-btn-ghost"
                      style={{ padding: "6px 10px", fontSize: 12.5 }}
                      onClick={() => updateDemoOrderStatus(o.orderId, "declined")}
                    >
                      Decline
                    </button>
                  </>
                )}
                <Link
                  to={`/r/${o.orderId}`}
                  onNavigate={props.onNavigate}
                  className="gr-btn-ghost"
                  style={{ padding: "6px 10px", fontSize: 12.5 }}
                >
                  Receipt
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function StudioSettingsPage(props: WorkspaceProps) {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
  const privy = getPrivyOnboardingConfig();
  const [resetDone, setResetDone] = useState(false);

  function handleReset() {
    resetDemoOrders();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1800);
  }

  return (
    <div className="gr-app-shell">
      <WorkspaceHeader workspace="studio" activeSection="settings" {...props} />
      <main className="gr-app-inner">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "Studio", to: "/app/studio" },
            { label: "Settings" },
          ]}
          backTo="/app/studio"
          backLabel="Back to Queue"
          onNavigate={props.onNavigate}
        />

        <div style={{ marginBottom: 24 }}>
          <span className="gr-eyebrow gr-eyebrow-copper">Studio workspace · @studio</span>
          <h1 className="gr-display gr-display-md" style={{ marginTop: 6 }}>Settings</h1>
          <p className="gr-lead" style={{ fontSize: 14, marginTop: 6 }}>
            Runtime configuration, connected signers, and local demo controls for this browser.
          </p>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 18 }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 500 }}>Endpoints &amp; Auth</h2>
          <dl className="gr-receipt-dl">
            <div className="gr-receipt-dl-row">
              <dt>API base URL</dt>
              <dd className="gr-mono" style={{ fontSize: 12.5 }}>
                {apiBase || "Not set (local demo fallback only)"}
              </dd>
            </div>
            {privy.configured && (
              <div className="gr-receipt-dl-row">
                <dt>Privy sign-in</dt>
                <dd className="gr-mono" style={{ fontSize: 12.5 }}>
                  Configured
                </dd>
              </div>
            )}
            <div className="gr-receipt-dl-row">
              <dt>EVM wallet</dt>
              <dd className="gr-mono" style={{ fontSize: 12.5 }}>
                {props.connectedWallet
                  ? `${props.connectedWallet} (${props.connectedChainLabel ?? "Unknown chain"})`
                  : "Not connected"}
              </dd>
            </div>
            <div className="gr-receipt-dl-row">
              <dt>Stellar signer (Varial / Freighter)</dt>
              <dd className="gr-mono" style={{ fontSize: 12.5 }}>
                {props.freighterAddress ?? "Not connected"}
              </dd>
            </div>
          </dl>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 18 }}>
            <button type="button" className="gr-btn-ghost" onClick={props.onConnectEvm}>
              {props.connectedWallet ? "Reconnect EVM wallet" : "Connect EVM wallet"}
            </button>
            <button type="button" className="gr-btn-ghost" onClick={props.onConnectFreighter}>
              {props.freighterAddress ? "Reconnect Stellar wallet" : "Connect Stellar wallet"}
            </button>
            <Link to="/connect?returnTo=/app/studio/settings" onNavigate={props.onNavigate} className="gr-btn-ghost">
              Open sign-in buffer
            </Link>
          </div>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20 }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 500 }}>Local demo data</h2>
          <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--ink-muted)" }}>
            Clears any simulated orders stored in this browser and restores the seeded examples.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="gr-btn-ghost" onClick={handleReset}>
              {resetDone ? <CheckIcon size={15} /> : <ArrowCounterClockwiseIcon size={15} />}
              {resetDone ? "Demo orders reset" : "Reset demo orders"}
            </button>
            <Link to="/@studio" onNavigate={props.onNavigate} className="gr-inline-link">
              Open public /@studio <ArrowRightIcon size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
