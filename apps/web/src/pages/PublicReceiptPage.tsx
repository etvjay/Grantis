import { useEffect, useState } from "react";
import {
  ArrowLeftIcon,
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
} from "../state/demoOrders";
import { BrandMark } from "../components/AppHeader";

interface PublicReceiptLookupProps {
  onNavigate: (to: string) => void;
}

export function PublicReceiptLookupPage({ onNavigate }: PublicReceiptLookupProps) {
  const [input, setInput] = useState("gr_pending_01");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = input.trim().replace(/^.*\/r\//, "");
    if (cleaned) onNavigate(`/r/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Receipt lookup">
          <button type="button" className="gr-brand" onClick={() => onNavigate("/")}>
            <BrandMark />
            Grantis
          </button>
          <span className="gr-eyebrow" style={{ justifySelf: "center" }}>Open a receipt</span>
          <div className="gr-nav-actions">
            <button type="button" className="gr-btn-ghost" onClick={() => onNavigate("/@studio")}>
              /@studio
            </button>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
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
            <div className="gr-eyebrow" style={{ marginBottom: 10 }}>Seeded examples</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="gr-btn-ghost"
                onClick={() => onNavigate("/r/gr_pending_01")}
              >
                Pending receipt
              </button>
              <button
                type="button"
                className="gr-btn-ghost"
                onClick={() => onNavigate("/r/gr_active_02")}
              >
                Active pass receipt
              </button>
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
  const [order, setOrder] = useState<DemoOrder | null>(() => findDemoOrder(orderId));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sync = () => setOrder(findDemoOrder(orderId));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-orders-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-orders-updated", sync);
    };
  }, [orderId]);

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
          <button type="button" className="gr-brand" onClick={() => onNavigate("/")}>
            <BrandMark />
            Grantis
          </button>
          <span className="gr-eyebrow gr-mono" style={{ justifySelf: "center" }}>
            /r/{orderId}
          </span>
          <div className="gr-nav-actions">
            <button type="button" className="gr-btn-ghost" onClick={() => onNavigate("/app/studio")}>
              Studio Queue
            </button>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <button
          type="button"
          className="gr-inline-link"
          style={{ marginBottom: 18 }}
          onClick={() => onNavigate("/r")}
        >
          <ArrowLeftIcon size={14} weight="regular" aria-hidden="true" />
          Open another receipt
        </button>

        {!order ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Receipt not found.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              Order <span className="gr-mono">{orderId}</span> was not found in this browser or
              seeded dataset.
            </p>
            <button type="button" className="gr-btn-copper" onClick={() => onNavigate("/r/gr_pending_01")}>
              View seeded pending receipt
            </button>
          </div>
        ) : (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            {order.isDemo && (
              <div className="gr-demo-banner">Demo data · no transaction sent</div>
            )}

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
                ? "The studio reviews this next. You can close this page and check back anytime."
                : order.status === "active"
                  ? "The pass is verified active on Avalanche Fuji for the recipient below."
                  : order.note ?? "Check verification details below."}
            </p>

            <dl className="gr-receipt-dl">
              <div className="gr-receipt-dl-row">
                <dt>Payment</dt>
                <dd className="gr-mono gr-tabular">{order.amountUsdc} USDC ({order.sourceChainLabel})</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Settled on Stellar</dt>
                <dd className="gr-mono gr-tabular">{order.stellarAmountUsdc} USDC</dd>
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

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 22 }}>
              <button type="button" className="gr-btn-copper" onClick={copyLink}>
                {copied ? <CheckIcon size={15} weight="regular" /> : <CopyIcon size={15} weight="regular" />}
                {copied ? "Copied receipt link" : "Copy receipt link"}
              </button>
              <button
                type="button"
                className="gr-btn-ghost"
                onClick={() => setOrder(findDemoOrder(orderId))}
              >
                Check again
              </button>
            </div>

            {(order.stellarTxUrl || order.fujiTxUrl) && (
              <div style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--rule)" }}>
                <div className="gr-eyebrow" style={{ marginBottom: 8 }}>Verification details</div>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                  {order.stellarTxUrl && (
                    <a href={order.stellarTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                      Stellar settlement <ArrowSquareOutIcon size={13} aria-hidden="true" />
                    </a>
                  )}
                  {order.fujiTxUrl && (
                    <a href={order.fujiTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                      Approval dispatch <ArrowSquareOutIcon size={13} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            )}

            <p style={{ margin: "18px 0 0", fontSize: 12, color: "var(--ink-muted)" }}>
              Anyone with this link can view this receipt; it cannot grant access.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
