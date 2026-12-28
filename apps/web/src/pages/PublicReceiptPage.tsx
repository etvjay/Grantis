import { useCallback, useEffect, useState } from "react";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  ReceiptIcon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import {
  findDemoOrder,
  statusBadgeKey,
  statusHeadline,
  type DemoOrder,
  type DemoOrderStatus,
} from "../state/demoOrders";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { QrPassCard } from "../components/QrPassCard";
import { Link } from "../routing/router";

interface ApiReceiptPayload {
  order?: {
    id: string;
    merchantHandle: string;
    buyerFujiWallet: string;
    invoice?: {
      netDueEvmUnits?: string;
      netDueStellarUnits?: string;
    };
    payment?: {
      status?: string;
      stellarForwardExplorerUrl?: string | null;
      stellarSettledAmount?: string | null;
    };
    grant?: {
      status?: string;
      passExpiresAt?: string | null;
      fujiGrantExplorerUrl?: string | null;
      stellarApprovalExplorerUrl?: string | null;
    };
    createdAt?: string;
    updatedAt?: string;
  };
}

function formatUnits(raw: string | undefined, decimals: number): string {
  if (!raw || !/^\d+$/.test(raw)) return (0).toFixed(decimals);
  const val = BigInt(raw);
  const divisor = 10n ** BigInt(decimals);
  const whole = val / divisor;
  const frac = (val % divisor).toString().padStart(decimals, "0");
  return `${whole.toString()}.${frac}`;
}

function mapApiOrderToView(api: NonNullable<ApiReceiptPayload["order"]>): DemoOrder {
  const payStatus = api.payment?.status ?? "confirming";
  const grantStatus = api.grant?.status ?? "awaiting_approval";

  let status: DemoOrderStatus = "paid_awaiting_approval";
  if (grantStatus === "granted" || grantStatus === "active") {
    status = "active";
  } else if (grantStatus === "declined" || grantStatus === "revoked") {
    status = "declined";
  } else if (grantStatus === "approval_submitted" || grantStatus === "delivering") {
    status = "approved_delivering";
  } else if (payStatus === "awaiting_payment" || payStatus === "confirming") {
    status = "confirming";
  }

  return {
    orderId: api.id,
    handle: api.merchantHandle.replace(/^@/, ""),
    buyerWallet: api.buyerFujiWallet,
    sourceChainKey: "fuji",
    sourceChainLabel: "Avalanche Fuji",
    sourceChainId: 43113,
    amountUsdc: formatUnits(api.invoice?.netDueEvmUnits, 6),
    stellarAmountUsdc: api.payment?.stellarSettledAmount
      ? formatUnits(api.payment.stellarSettledAmount, 7)
      : formatUnits(api.invoice?.netDueStellarUnits, 7),
    status,
    createdAt: api.createdAt ?? new Date().toISOString(),
    updatedAt: api.updatedAt ?? new Date().toISOString(),
    isDemo: false,
    note:
      status === "confirming"
        ? "Awaiting on-chain payment confirmation before studio approval."
        : undefined,
    stellarTxUrl: api.payment?.stellarForwardExplorerUrl ?? undefined,
    approvalTxUrl: api.grant?.stellarApprovalExplorerUrl ?? undefined,
    fujiTxUrl: api.grant?.fujiGrantExplorerUrl ?? undefined,
  };
}

interface PublicReceiptLookupProps {
  onNavigate: (to: string) => void;
}

export function PublicReceiptLookupPage({ onNavigate }: PublicReceiptLookupProps) {
  const [input, setInput] = useState("ord_c15d545bb494");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = input.trim().replace(/^.*\/r\//, "");
    if (cleaned) onNavigate(`/r/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Receipt lookup">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <span className="gr-eyebrow" style={{ justifySelf: "center" }}>Open a receipt</span>
          <div className="gr-nav-actions">
            <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-ghost">
              /@studio
            </Link>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "Receipts" },
          ]}
          backTo="/"
          backLabel="Back to Grantis"
          onNavigate={onNavigate}
        />

        <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
          <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
            Open a receipt
          </h1>
          <p className="gr-lead" style={{ fontSize: 14, marginBottom: 20 }}>
            Paste a receipt link or order ID. No account or wallet required.
          </p>

          <form onSubmit={handleSubmit}>
            <div className="gr-field">
              <label htmlFor="gr-receipt-id">Receipt URL or order ID</label>
              <input
                id="gr-receipt-id"
                className="gr-input gr-mono"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="gr_pending_01"
              />
            </div>
            <button type="submit" className="gr-btn-copper" style={{ width: "100%" }}>
              Open receipt
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--rule)" }}>
            <div className="gr-eyebrow" style={{ marginBottom: 10 }}>Examples</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link to="/r/ord_c15d545bb494" onNavigate={onNavigate} className="gr-btn-ghost">
                Live active receipt (ord_c15d545bb494)
              </Link>
              <Link to="/r/gr_pending_01" onNavigate={onNavigate} className="gr-btn-ghost">
                Sample pending receipt
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface PublicReceiptPageProps {
  orderId: string;
  onNavigate: (to: string) => void;
}

export function PublicReceiptPage({ orderId, onNavigate }: PublicReceiptPageProps) {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const [order, setOrder] = useState<DemoOrder | null>(() => findDemoOrder(orderId));
  const [passExpiresAt, setPassExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !findDemoOrder(orderId) && Boolean(apiBase));
  const [apiError, setApiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadOrder = useCallback(async () => {
    const localMatch = findDemoOrder(orderId);
    if (!apiBase) {
      setOrder(localMatch);
      setPassExpiresAt(null);
      setLoading(false);
      setApiError(null);
      return;
    }

    if (!localMatch) {
      setLoading(true);
    }
    setApiError(null);

    try {
      const res = await fetch(`${apiBase}/v1/orders/${encodeURIComponent(orderId)}`, {
        headers: { accept: "application/json" },
      });
      if (res.ok) {
        const data = (await res.json()) as ApiReceiptPayload;
        if (data.order) {
          setOrder(mapApiOrderToView(data.order));
          setPassExpiresAt(data.order.grant?.passExpiresAt ?? null);
          setLoading(false);
          return;
        }
      } else if (res.status !== 404) {
        setApiError(`Live API returned HTTP ${res.status}.`);
      }
    } catch {
      if (!localMatch) {
        setApiError("Could not reach the live receipt API.");
      }
    }

    setOrder(localMatch);
    setPassExpiresAt(null);
    setLoading(false);
  }, [apiBase, orderId]);

  useEffect(() => {
    void loadOrder();
    const sync = () => {
      void loadOrder();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-orders-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-orders-updated", sync);
    };
  }, [loadOrder]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/r/${orderId}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  const badgeKey = order ? statusBadgeKey(order.status) : "closed";
  const StateIcon =
    order?.status === "active"
      ? IdentificationBadgeIcon
      : order?.status === "paid_awaiting_approval"
        ? HourglassIcon
        : order?.status === "declined" || order?.status === "unavailable_503"
          ? WarningOctagonIcon
          : ReceiptIcon;

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Receipt">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <span className="gr-eyebrow gr-mono" style={{ justifySelf: "center" }}>
            /r/{orderId}
          </span>
          <div className="gr-nav-actions">
            <Link to="/app/studio" onNavigate={onNavigate} className="gr-btn-ghost">
              Studio Queue
            </Link>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "Receipts", to: "/r" },
            { label: orderId },
          ]}
          backTo="/r"
          backLabel="Open another receipt"
          onNavigate={onNavigate}
        />

        {loading ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Loading receipt…
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 0 }}>
              Checking live order <span className="gr-mono">{orderId}</span>.
            </p>
          </div>
        ) : !order ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Receipt not found.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              Order <span className="gr-mono">{orderId}</span> was not found in the live API, this
              browser, or the seeded dataset.
              {apiError ? ` (${apiError})` : ""}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link to="/r/gr_pending_01" onNavigate={onNavigate} className="gr-btn-copper">
                View seeded pending receipt
              </Link>
              <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-ghost">
                Open /@studio
              </Link>
            </div>
          </div>
        ) : (
          <>
            <QrPassCard
              orderId={order.orderId}
              handle={order.handle}
              buyerWallet={order.buyerWallet}
              status={order.status}
              sourceChainLabel={order.sourceChainLabel}
              amountUsdc={order.amountUsdc}
              isDemo={Boolean(order.isDemo)}
              passExpiresAt={passExpiresAt}
              apiBase={apiBase}
              onRefreshOrder={loadOrder}
            />

            <div className="gr-plate" data-level="2" style={{ padding: 28, marginTop: 18 }}>
              <div className="gr-demo-banner">
                {order.isDemo ? "Sample data · no transaction sent" : "Live order · fetched from Grantis API"}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
                <span className="gr-eyebrow">@{order.handle} · {order.orderId}</span>
                <span className="gr-state" data-state={badgeKey}>
                  <StateIcon size={16} weight="regular" aria-hidden="true" />
                  {statusHeadline(order.status)}
                </span>
              </div>

              <h1 className="gr-display gr-display-md" style={{ marginBottom: 8 }}>
                {statusHeadline(order.status)}
              </h1>
              <p className="gr-lead" style={{ fontSize: 14, marginBottom: 20 }}>
                {order.status === "paid_awaiting_approval"
                  ? "No need to pay again. Check back here once the studio decides."
                  : order.status === "active"
                    ? "Your pass is active on Avalanche Fuji for the wallet below. If the expiry date is more than 30 days out, two 30-day passes were added together on this wallet."
                    : order.note ?? "Check verification details below."}
              </p>

              <dl className="gr-receipt-dl">
                <div className="gr-receipt-dl-row">
                  <dt>{order.status === "confirming" ? "Expected payment" : "Payment"}</dt>
                  <dd className="gr-mono gr-tabular">10 USDC ({order.sourceChainLabel})</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>{order.status === "confirming" ? "Expected on Stellar" : "Settled on Stellar"}</dt>
                  <dd className="gr-mono gr-tabular">10 USDC</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Recipient (Fuji)</dt>
                  <dd className="gr-mono">{order.buyerWallet}</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Last updated</dt>
                  <dd className="gr-mono" style={{ fontSize: 12 }}>{order.updatedAt.slice(0, 19).replace("T", " ")} UTC</dd>
                </div>
              </dl>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}>
                <button type="button" className="gr-btn-copper" onClick={copyLink}>
                  {copied ? <CheckIcon size={15} weight="regular" /> : <CopyIcon size={15} weight="regular" />}
                  {copied ? "Copied receipt link" : "Copy receipt link"}
                </button>
              </div>

              {(order.stellarTxUrl || order.approvalTxUrl || order.fujiTxUrl) && (
                <div style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--rule)" }}>
                  <div className="gr-eyebrow" style={{ marginBottom: 8 }}>On-chain transactions</div>
                  <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                    {order.stellarTxUrl && (
                      <a href={order.stellarTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                        Payment settlement (Stellar) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                      </a>
                    )}
                    {order.approvalTxUrl && (
                      <a href={order.approvalTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                        Studio approval (Stellar) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                      </a>
                    )}
                    {order.fujiTxUrl && (
                      <a href={order.fujiTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                        Pass delivery (Fuji) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--rule)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <p style={{ margin: 0, fontSize: 12, color: "var(--ink-muted)" }}>
                  Anyone with this link can view this receipt; it cannot grant access.
                </p>
                <Link to="/docs" onNavigate={onNavigate} className="gr-inline-link" style={{ fontSize: 12.5 }}>
                  How receipts are verified
                </Link>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
