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
import { Link } from "../routing/router";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import {
  approveEscrowOrder,
  declineEscrowOrder,
  getEscrowOrder,
  getEscrowPass,
  listRecentEscrowOrderKeys,
  type EscrowOrderView,
} from "../wallets/escrowClient";
import type { FreighterSession } from "../wallets/freighterWallet";
import {
  formatStellarEscrowError,
  formatUtcDateTime,
  getConfiguredStudioStellarAddress,
  isValidStudioEscrowOrder,
  loadLocalEscrowKeys,
  saveLocalEscrowRecord,
} from "../state/escrowStore";

interface WorkspaceProps {
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  connectedChainLabel: string | null;
  freighterAddress: string | null;
  freighterSession?: FreighterSession | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

function buyerEscrowLabel(order: EscrowOrderView): string {
  if (order.status === "escrowed") return "Paid, waiting for approval";
  if (order.status === "approved") return "Approved, you can enter";
  return order.resolvedAt > order.approvalDeadline
    ? "Expired, money returned"
    : "Declined, money returned";
}

function studioEscrowLabel(order: EscrowOrderView): string {
  if (order.status === "escrowed") return "Waiting for you";
  if (order.status === "approved") return "Approved";
  return order.resolvedAt > order.approvalDeadline
    ? "Expired, refunded"
    : "Declined, refunded";
}

function escrowBadge(order: EscrowOrderView): "waiting" | "active" | "closed" {
  if (order.status === "approved") return "active";
  if (order.status === "escrowed") return "waiting";
  return "closed";
}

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

  const [realOrders, setRealOrders] = useState<EscrowOrderView[]>([]);
  const [realPass, setRealPass] = useState<{ active: boolean; expiresAt: number } | null>(null);
  const [loadingReal, setLoadingReal] = useState(false);
  const [realError, setRealError] = useState<string | null>(null);

  const loadBuyerOrders = useCallback(async () => {
    const wallet = props.freighterAddress;
    if (!wallet) {
      setRealOrders([]);
      setRealPass(null);
      setRealError(null);
      setLoadingReal(false);
      return;
    }

    if (!studioConfig.address) {
      setRealOrders([]);
      setRealPass(null);
      setRealError("Can't check right now");
      setLoadingReal(false);
      return;
    }

    setLoadingReal(true);
    setRealError(null);
    let eventScanFailed = false;
    let recentKeys: string[] = [];
    try {
      recentKeys = await listRecentEscrowOrderKeys(studioConfig.address);
    } catch {
      eventScanFailed = true;
    }

    const keys = [...new Set([...recentKeys, ...loadLocalEscrowKeys()])];
    if (keys.length === 0) {
      setRealOrders([]);
      setRealPass(null);
      setRealError(eventScanFailed ? "Can't check right now" : null);
      setLoadingReal(false);
      return;
    }

    const results = await Promise.allSettled(keys.map((k) => getEscrowOrder(k)));
    const loaded: EscrowOrderView[] = [];
    let failedCount = 0;
    for (const r of results) {
      if (r.status === "fulfilled") {
        if (
          r.value &&
          isValidStudioEscrowOrder(r.value, studioConfig.address) &&
          (r.value.payer === wallet || r.value.beneficiary === wallet)
        ) {
          loaded.push(r.value);
        }
      } else {
        failedCount += 1;
      }
    }

    loaded.sort((a, b) => b.openedAt - a.openedAt);
    if (failedCount === results.length || (eventScanFailed && loaded.length === 0 && failedCount > 0)) {
      setRealOrders([]);
      setRealPass(null);
      setRealError("Can't check right now");
      setLoadingReal(false);
      return;
    }

    let pass: { active: boolean; expiresAt: number } | null = null;
    if (loaded.some((o) => o.status === "approved")) {
      try {
        pass = await getEscrowPass(wallet);
      } catch {
        pass = null;
      }
    }

    setRealOrders(loaded);
    setRealPass(pass);
    setRealError(eventScanFailed ? "Could not load recent chain events; showing locally saved orders." : null);
    setLoadingReal(false);
  }, [props.freighterAddress, studioConfig.address]);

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
              Real orders (Stellar Testnet)
            </h2>
            {props.freighterAddress && studioConfig.address && (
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
          ) : !props.freighterAddress ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
                Connect your Stellar wallet to see your real escrow orders and passes.
              </p>
              <button type="button" className="gr-btn-copper" onClick={props.onConnectFreighter}>
                Connect Stellar wallet
              </button>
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
              No real Stellar escrow orders found for <span className="gr-mono">{shortAddr(props.freighterAddress)}</span>.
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
                const Icon =
                  o.status === "approved"
                    ? IdentificationBadgeIcon
                    : o.status === "escrowed"
                      ? HourglassIcon
                      : WarningOctagonIcon;
                return (
                  <div key={o.orderKeyHex} className="gr-aud-row">
                    <div>
                      <div className="gr-mono" style={{ fontSize: 13 }}>
                        esc_{o.orderKeyHex.slice(0, 10)}…{o.orderKeyHex.slice(-6)}
                      </div>
                      <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                        10 USDC · Studio {shortAddr(o.studio)}
                      </div>
                    </div>
                    <div>
                      <span className="gr-state" data-state={escrowBadge(o)}>
                        <Icon size={15} aria-hidden="true" />
                        {buyerEscrowLabel(o)}
                      </span>
                    </div>
                    <Link to={`/r/esc_${o.orderKeyHex}`} onNavigate={props.onNavigate} className="gr-inline-link">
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
  const studioConfig = getConfiguredStudioStellarAddress();
  const isStudioWallet = Boolean(
    studioConfig.address &&
      props.freighterAddress &&
      props.freighterAddress === studioConfig.address,
  );

  const [copiedLink, setCopiedLink] = useState(false);
  const [realOrders, setRealOrders] = useState<EscrowOrderView[]>([]);
  const [loadingReal, setLoadingReal] = useState(false);
  const [realError, setRealError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  const loadRealOrders = useCallback(async () => {
    if (!studioConfig.address || !isStudioWallet) {
      setRealOrders([]);
      setRealError(null);
      setLoadingReal(false);
      return;
    }

    setLoadingReal(true);
    setRealError(null);
    let eventScanFailed = false;
    let recentKeys: string[] = [];
    try {
      recentKeys = await listRecentEscrowOrderKeys(studioConfig.address);
    } catch {
      eventScanFailed = true;
    }

    const keys = [...new Set([...recentKeys, ...loadLocalEscrowKeys()])];
    if (keys.length === 0) {
      setRealOrders([]);
      setRealError(eventScanFailed ? "Can't check right now" : null);
      setLoadingReal(false);
      return;
    }

    const results = await Promise.allSettled(keys.map((k) => getEscrowOrder(k)));
    const loaded: EscrowOrderView[] = [];
    let failedCount = 0;
    for (const r of results) {
      if (r.status === "fulfilled") {
        if (r.value && isValidStudioEscrowOrder(r.value, studioConfig.address)) {
          loaded.push(r.value);
        }
      } else {
        failedCount += 1;
      }
    }

    loaded.sort((a, b) => b.openedAt - a.openedAt);
    if (failedCount === results.length || (eventScanFailed && loaded.length === 0 && failedCount > 0)) {
      setRealOrders([]);
      setRealError("Can't check right now");
      setLoadingReal(false);
      return;
    }

    setRealOrders(loaded);
    setRealError(eventScanFailed ? "Could not load recent chain events; showing locally saved orders." : null);
    setLoadingReal(false);
  }, [isStudioWallet, studioConfig.address]);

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

  async function handleStudioAction(orderKeyHex: string, kind: "approve" | "decline") {
    setActionError(null);
    setActionStatus(null);
    if (!props.freighterAddress || !isStudioWallet) {
      setActionError("Connect the studio wallet to approve orders.");
      return;
    }
    if (props.freighterSession && !props.freighterSession.isTestnet) {
      setActionError("Switch your Stellar wallet to Testnet before approving or declining orders.");
      return;
    }

    setBusyKey(orderKeyHex);
    setActionStatus("Waiting for wallet…");
    try {
      const txHash =
        kind === "approve"
          ? await approveEscrowOrder(orderKeyHex, props.freighterAddress)
          : await declineEscrowOrder(orderKeyHex, props.freighterAddress);
      saveLocalEscrowRecord({ orderKeyHex, resolveTxHash: txHash });
      setActionStatus(null);
      await loadRealOrders();
    } catch (e) {
      setActionStatus(null);
      setActionError(formatStellarEscrowError(e, "action"));
    } finally {
      setBusyKey(null);
    }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/@studio`);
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
            <span className="gr-eyebrow gr-eyebrow-copper">Studio workspace · @studio</span>
            <h1 className="gr-display gr-display-md" style={{ marginTop: 6 }}>Approval queue</h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="gr-btn-copper" onClick={copyShareLink}>
              {copiedLink ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
              {copiedLink ? "Copied /@studio link" : "Copy checkout link"}
            </button>
          </div>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>
              Real orders (Stellar Testnet escrow)
            </h2>
            {isStudioWallet && (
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
          ) : !isStudioWallet ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink)" }}>
                  Connect the studio wallet to approve orders.
                </p>
                {props.freighterAddress && (
                  <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--ink-muted)" }}>
                    Connected wallet <span className="gr-mono">{shortAddr(props.freighterAddress)}</span> does not match{" "}
                    <span className="gr-mono">{shortAddr(studioConfig.address)}</span>.
                  </p>
                )}
              </div>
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

              {loadingReal && realOrders.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
                  Checking Stellar Testnet for escrow orders…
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
                  No real escrow orders found yet for studio{" "}
                  <span className="gr-mono">{shortAddr(studioConfig.address)}</span>.
                </p>
              ) : (
                <>
                  {realError && (
                    <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "#e8b4a0" }}>
                      {realError}
                    </p>
                  )}
                  {realOrders.map((o) => {
                    const isBusy = busyKey === o.orderKeyHex;
                    const Icon =
                      o.status === "approved"
                        ? IdentificationBadgeIcon
                        : o.status === "escrowed"
                          ? HourglassIcon
                          : WarningOctagonIcon;
                    return (
                      <div key={o.orderKeyHex} className="gr-aud-row gr-queue-row">
                        <div className="gr-queue-details">
                          <div className="gr-mono" style={{ fontSize: 13.5 }}>
                            esc_{o.orderKeyHex.slice(0, 10)}…{o.orderKeyHex.slice(-6)}
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--ink-muted)", wordBreak: "break-word" }}>
                            10 USDC · Buyer {shortAddr(o.payer)}
                          </div>
                        </div>
                        <div className="gr-queue-status">
                          <span className="gr-state" data-state={escrowBadge(o)}>
                            <Icon size={15} aria-hidden="true" />
                            {studioEscrowLabel(o)}
                          </span>
                        </div>
                        <div className="gr-queue-actions">
                          {o.status === "escrowed" && (
                            <>
                              <button
                                type="button"
                                className="gr-btn-copper"
                                style={{ padding: "6px 12px", fontSize: 12.5 }}
                                disabled={Boolean(busyKey)}
                                onClick={() => void handleStudioAction(o.orderKeyHex, "approve")}
                              >
                                {isBusy ? "Waiting for wallet…" : "Approve"}
                              </button>
                              <button
                                type="button"
                                className="gr-btn-ghost"
                                style={{ padding: "6px 10px", fontSize: 12.5 }}
                                disabled={Boolean(busyKey)}
                                onClick={() => void handleStudioAction(o.orderKeyHex, "decline")}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          <Link
                            to={`/r/esc_${o.orderKeyHex}`}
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
