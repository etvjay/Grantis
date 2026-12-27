import { useEffect, useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  ReceiptIcon,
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

interface WorkspaceProps {
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  connectedChainLabel: string | null;
  freighterAddress: string | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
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
  const orders = useSyncedOrders();
  const pending = orders.filter((o) => o.status === "paid_awaiting_approval" || o.status === "confirming");
  const active = orders.filter((o) => o.status === "active");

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
        <div className="gr-demo-banner">Demo workspace · local browser state</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
          <div>
            <span className="gr-eyebrow">Buyer workspace</span>
            <h1 className="gr-display gr-display-md" style={{ marginTop: 6 }}>My tickets</h1>
          </div>
          <Link to="/@studio" onNavigate={props.onNavigate} className="gr-btn-copper">
            Pay @studio pass
          </Link>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20, marginBottom: 18 }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 500 }}>
            Pending approval ({pending.length})
          </h2>
          {pending.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              No pending tickets yet. Open <span className="gr-mono">/@studio</span> to create one.
            </p>
          ) : (
            pending.map((o) => (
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
          <h2 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 500 }}>
            Active passes ({active.length})
          </h2>
          {active.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-muted)" }}>
              No active passes yet.
            </p>
          ) : (
            active.map((o) => (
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
  const orders = useSyncedOrders();
  const [copiedLink, setCopiedLink] = useState(false);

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
        <div className="gr-demo-banner">Demo studio queue · synced across tabs</div>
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
            <button type="button" className="gr-btn-ghost" onClick={resetDemoOrders}>
              <ArrowCounterClockwiseIcon size={15} />
              Reset demo
            </button>
          </div>
        </div>

        <div className="gr-plate" data-level="1" style={{ padding: 20 }}>
          {orders.map((o) => (
            <div key={o.orderId} className="gr-aud-row" style={{ gridTemplateColumns: "1.4fr 1.2fr auto" }}>
              <div>
                <div className="gr-mono" style={{ fontSize: 13.5 }}>{o.orderId}</div>
                <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                  {o.amountUsdc} USDC from {o.sourceChainLabel} → Fuji {o.buyerWallet}
                </div>
              </div>
              <div>
                <span className="gr-state" data-state={statusBadgeKey(o.status)}>
                  <ReceiptIcon size={15} aria-hidden="true" />
                  {statusHeadline(o.status)}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {o.status === "paid_awaiting_approval" && (
                  <>
                    <button
                      type="button"
                      className="gr-btn-copper"
                      style={{ padding: "6px 12px", fontSize: 12.5 }}
                      onClick={() => updateDemoOrderStatus(o.orderId, "active")}
                    >
                      Approve &amp; dispatch (demo)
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
            <div className="gr-receipt-dl-row">
              <dt>Privy sign-in</dt>
              <dd className="gr-mono" style={{ fontSize: 12.5 }}>
                {privy.configured ? "Configured" : "Not configured (VITE_PRIVY_APP_ID missing)"}
              </dd>
            </div>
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
              {props.connectedWallet ? "Reconnect EVM" : "Connect EVM"}
            </button>
            <button type="button" className="gr-btn-ghost" onClick={props.onConnectFreighter}>
              {props.freighterAddress ? "Reconnect Varial (Freighter)" : "Connect Varial (Freighter)"}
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
