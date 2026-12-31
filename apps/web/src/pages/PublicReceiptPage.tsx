import { useCallback, useEffect, useRef, useState } from "react";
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
import { QrPassCard, type LiveAccessState } from "../components/QrPassCard";
import { Link } from "../routing/router";
import { CROSS_CHAIN_PREFIX } from "../state/crossChainStore";
import { CrossChainReceiptPage } from "./CrossChainReceiptPage";
import {
  ESCROW_CONTRACT_ID,
  getEscrowOrder,
  getEscrowOrderTxHashes,
  getEscrowPass,
  type EscrowOrderTxHashes,
  type EscrowOrderView,
} from "../wallets/escrowClient";
import { sendOverdueRefund } from "../wallets/courier";
import {
  ESCROW_KEY_HEX_RE,
  KNOWN_ESCROW_TX_HASHES,
  STELLAR_EXPERT_CONTRACT_URL,
  formatStellarEscrowError,
  formatUtcDateTime,
  getConfiguredStudioStellarAddress,
  getLocalEscrowRecord,
  saveLocalEscrowRecord,
  stellarExpertTxUrl,
  validateStudioEscrowOrder,
} from "../state/escrowStore";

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
    sourceChain?: string | null;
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

function resolveChainMeta(raw?: string | null): { label?: string; id?: number } {
  if (raw === "ethereum-sepolia") return { label: "Ethereum Sepolia", id: 11155111 };
  if (raw === "avalanche-fuji") return { label: "Avalanche Fuji", id: 43113 };
  if (raw === "base-sepolia") return { label: "Base Sepolia", id: 84532 };
  if (raw === "stellar-testnet") return { label: "Stellar Testnet" };
  return {};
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

  const chainMeta = resolveChainMeta(api.sourceChain);

  return {
    orderId: api.id,
    handle: api.merchantHandle.replace(/^@/, ""),
    buyerWallet: api.buyerFujiWallet,
    sourceChainKey:
      api.sourceChain === "ethereum-sepolia"
        ? "ethereum-sepolia"
        : api.sourceChain === "base-sepolia"
          ? "base-sepolia"
          : "fuji",
    sourceChainLabel: chainMeta.label,
    sourceChainId: chainMeta.id,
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
  const [input, setInput] = useState(
    "esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e",
  );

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
                placeholder="esc_..."
              />
            </div>
            <button type="submit" className="gr-btn-copper" style={{ width: "100%" }}>
              Open receipt
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--rule)" }}>
            <div className="gr-eyebrow" style={{ marginBottom: 10 }}>Examples</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link
                to="/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e"
                onNavigate={onNavigate}
                className="gr-btn-ghost"
              >
                Approved escrow receipt
              </Link>
              <Link
                to="/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6"
                onNavigate={onNavigate}
                className="gr-btn-ghost"
              >
                Declined escrow receipt (refunded)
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

function EscrowReceiptPage({
  orderId,
  onNavigate,
}: PublicReceiptPageProps) {
  const escrowKeyHex = orderId.slice(4);
  const isValidKey = ESCROW_KEY_HEX_RE.test(escrowKeyHex);
  const studioConfig = getConfiguredStudioStellarAddress();

  const [escrowOrder, setEscrowOrder] = useState<EscrowOrderView | null>(null);
  const [escrowPass, setEscrowPass] = useState<{ active: boolean; expiresAt: number } | null>(null);
  const [loading, setLoading] = useState<boolean>(isValidKey && Boolean(studioConfig.address));
  const [notFound, setNotFound] = useState<boolean>(!isValidKey);
  const [pendingConfirming, setPendingConfirming] = useState<boolean>(false);
  const [invalidOrder, setInvalidOrder] = useState<boolean>(false);
  const [readError, setReadError] = useState<string | null>(() =>
    isValidKey && !studioConfig.address ? "Can't check right now" : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [claimingRefund, setClaimingRefund] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowUnix, setNowUnix] = useState(() => Math.floor(Date.now() / 1000));
  const [localVersion, setLocalVersion] = useState(0);
  const [eventTxHashes, setEventTxHashes] = useState<EscrowOrderTxHashes>({});
  const requestSeqRef = useRef(0);

  const loadEscrowOrder = useCallback(
    async (silent = false) => {
      const seq = ++requestSeqRef.current;
      if (!isValidKey) {
        setEscrowOrder(null);
        setEscrowPass(null);
        setPendingConfirming(false);
        setInvalidOrder(false);
        setReadError(null);
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!studioConfig.address) {
        // Fail closed when VITE_STUDIO_STELLAR_ADDRESS is not configured.
        setEscrowOrder(null);
        setEscrowPass(null);
        setPendingConfirming(false);
        setInvalidOrder(false);
        setNotFound(false);
        setReadError("Can't check right now");
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setReadError(null);
      }
      try {
        const ord = await getEscrowOrder(escrowKeyHex);
        if (seq !== requestSeqRef.current) return;
        if (!ord) {
          const rec = getLocalEscrowRecord(escrowKeyHex);
          if (rec?.pendingConfirmation) {
            setEscrowOrder(null);
            setEscrowPass(null);
            setInvalidOrder(false);
            setNotFound(false);
            setReadError(null);
            setPendingConfirming(true);
            setLoading(false);
            return;
          }
          setEscrowOrder(null);
          setEscrowPass(null);
          setInvalidOrder(false);
          setPendingConfirming(false);
          setReadError(null);
          setNotFound(true);
          setLoading(false);
          return;
        }
        if (getLocalEscrowRecord(escrowKeyHex)?.pendingConfirmation) {
          saveLocalEscrowRecord({ orderKeyHex: escrowKeyHex, pendingConfirmation: false });
        }
        const validation = validateStudioEscrowOrder(ord, studioConfig.address);
        if (validation === "unconfigured") {
          setEscrowOrder(null);
          setEscrowPass(null);
          setInvalidOrder(false);
          setPendingConfirming(false);
          setNotFound(false);
          setReadError("Can't check right now");
          setLoading(false);
          return;
        }
        if (validation === "invalid") {
          setEscrowOrder(null);
          setEscrowPass(null);
          setPendingConfirming(false);
          setNotFound(false);
          setReadError(null);
          setInvalidOrder(true);
          setLoading(false);
          return;
        }
        let pass: { active: boolean; expiresAt: number } | null = null;
        if (ord.status === "approved") {
          pass = await getEscrowPass(ord.beneficiary);
          if (seq !== requestSeqRef.current) return;
        }
        setNowUnix(Math.floor(Date.now() / 1000));
        setEscrowOrder(ord);
        setEscrowPass(pass);
        setInvalidOrder(false);
        setPendingConfirming(false);
        setReadError(null);
        setNotFound(false);
        setLoading(false);
      } catch {
        if (seq !== requestSeqRef.current) return;
        // Fail closed: never show active or inactive on a failed read.
        setEscrowOrder(null);
        setEscrowPass(null);
        setInvalidOrder(false);
        setPendingConfirming(false);
        setNotFound(false);
        setReadError("Can't check right now");
        setLoading(false);
      }
    },
    [escrowKeyHex, isValidKey, studioConfig.address],
  );

  useEffect(() => {
    setEscrowOrder(null);
    setEscrowPass(null);
    setActionError(null);
    setActionMessage(null);
    setPendingConfirming(false);
    setInvalidOrder(false);
    setNotFound(!isValidKey);
    setReadError(isValidKey && !studioConfig.address ? "Can't check right now" : null);
    void loadEscrowOrder(false);
  }, [isValidKey, loadEscrowOrder, orderId, studioConfig.address]);

  const shouldPoll =
    isValidKey &&
    Boolean(studioConfig.address) &&
    (escrowOrder?.status === "escrowed" || pendingConfirming || Boolean(readError));

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      setNowUnix(Math.floor(Date.now() / 1000));
      void loadEscrowOrder(true);
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [shouldPoll, loadEscrowOrder]);

  useEffect(() => {
    const sync = () => setLocalVersion((v) => v + 1);
    window.addEventListener("storage", sync);
    window.addEventListener("grantis-escrow-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("grantis-escrow-updated", sync);
    };
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/r/${orderId}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleClaimRefund() {
    setActionError(null);
    setClaimingRefund(true);
    setActionMessage("Sending the refund. This needs no wallet…");
    try {
      const { txHash } = await sendOverdueRefund("stellar", escrowKeyHex);
      saveLocalEscrowRecord({ orderKeyHex: escrowKeyHex, resolveTxHash: txHash });
      setLocalVersion((v) => v + 1);
      setActionMessage(null);
      await loadEscrowOrder(true);
    } catch (e) {
      setActionMessage(null);
      setActionError(formatStellarEscrowError(e, "action"));
    } finally {
      setClaimingRefund(false);
    }
  }

  const handleCustomLiveCheck = useCallback(async (): Promise<LiveAccessState> => {
    if (!studioConfig.address) {
      setEscrowOrder(null);
      setEscrowPass(null);
      setInvalidOrder(false);
      setPendingConfirming(false);
      setNotFound(false);
      setReadError("Can't check right now");
      return { kind: "unavailable", reason: "Can't check right now" };
    }
    const seq = ++requestSeqRef.current;
    try {
      const ord = await getEscrowOrder(escrowKeyHex);
      if (seq !== requestSeqRef.current) {
        return { kind: "unavailable", reason: "Can't check right now" };
      }
      if (!ord) {
        const rec = getLocalEscrowRecord(escrowKeyHex);
        setEscrowOrder(null);
        setEscrowPass(null);
        setInvalidOrder(false);
        setReadError(null);
        if (rec?.pendingConfirmation) {
          setNotFound(false);
          setPendingConfirming(true);
          return { kind: "unavailable", reason: "Payment sent, still confirming. Don't pay again." };
        }
        setPendingConfirming(false);
        setNotFound(true);
        return { kind: "unavailable", reason: "Order not found on contract" };
      }
      const validation = validateStudioEscrowOrder(ord, studioConfig.address);
      if (validation === "unconfigured") {
        setEscrowOrder(null);
        setEscrowPass(null);
        setInvalidOrder(false);
        setPendingConfirming(false);
        setNotFound(false);
        setReadError("Can't check right now");
        return { kind: "unavailable", reason: "Can't check right now" };
      }
      if (validation === "invalid") {
        setEscrowOrder(null);
        setEscrowPass(null);
        setPendingConfirming(false);
        setNotFound(false);
        setReadError(null);
        setInvalidOrder(true);
        return { kind: "unavailable", reason: "This isn’t a Grantis pass order" };
      }
      let pass: { active: boolean; expiresAt: number } | null = null;
      if (ord.status === "approved") {
        pass = await getEscrowPass(ord.beneficiary);
        if (seq !== requestSeqRef.current) {
          return { kind: "unavailable", reason: "Can't check right now" };
        }
      }
      setNowUnix(Math.floor(Date.now() / 1000));
      setEscrowOrder(ord);
      setEscrowPass(pass);
      setInvalidOrder(false);
      setPendingConfirming(false);
      setNotFound(false);
      setReadError(null);

      if (ord.status === "approved" && pass?.active) {
        return {
          kind: "active",
          expiresAt: pass.expiresAt ? new Date(pass.expiresAt * 1000).toISOString() : null,
        };
      }
      return { kind: "inactive" };
    } catch {
      if (seq !== requestSeqRef.current) {
        return { kind: "unavailable", reason: "Can't check right now" };
      }
      setEscrowOrder(null);
      setEscrowPass(null);
      setInvalidOrder(false);
      setPendingConfirming(false);
      setNotFound(false);
      setReadError("Can't check right now");
      return { kind: "unavailable", reason: "Can't check right now" };
    }
  }, [escrowKeyHex, studioConfig.address]);

  useEffect(() => {
    setEventTxHashes({});
    if (!isValidKey || !escrowOrder) return;
    let cancelled = false;
    void getEscrowOrderTxHashes(escrowKeyHex)
      .then((hashes) => {
        if (!cancelled) setEventTxHashes(hashes);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [escrowKeyHex, escrowOrder?.status, isValidKey]);

  void localVersion;
  const localRec = isValidKey ? getLocalEscrowRecord(escrowKeyHex) : null;
  const knownTx = isValidKey ? KNOWN_ESCROW_TX_HASHES[escrowKeyHex] : undefined;
  const resolvedOpenTxHash =
    eventTxHashes.openTxHash ?? localRec?.openTxHash ?? knownTx?.openTxHash;
  const resolvedOutcomeTxHash =
    escrowOrder?.status === "approved"
      ? (eventTxHashes.approvalTxHash ?? localRec?.resolveTxHash ?? knownTx?.approvalTxHash)
      : escrowOrder?.status === "refunded"
        ? (eventTxHashes.refundTxHash ?? localRec?.resolveTxHash ?? knownTx?.refundTxHash)
        : undefined;

  const isExpiredRefund = Boolean(
    escrowOrder &&
      escrowOrder.status === "refunded" &&
      escrowOrder.resolvedAt > escrowOrder.approvalDeadline,
  );
  const isPastDeadline = Boolean(
    escrowOrder && escrowOrder.status === "escrowed" && nowUnix > escrowOrder.approvalDeadline,
  );

  const isTestStudio = Boolean(escrowOrder && escrowOrder.studio !== studioConfig.address);
  const headline = escrowOrder
    ? escrowOrder.status === "escrowed"
      ? "Paid, waiting for approval"
      : escrowOrder.status === "approved"
        ? isTestStudio
          ? "Approved by a test studio"
          : "Approved, you can enter"
        : isExpiredRefund
          ? "Expired, money returned"
          : "Declined, money returned"
    : "";

  const paymentText = escrowOrder
    ? escrowOrder.status === "escrowed"
      ? "10 USDC held in escrow"
      : escrowOrder.status === "approved"
        ? "10 USDC paid to the studio"
        : "10 USDC refunded"
    : "";

  const accessText = escrowOrder
    ? escrowOrder.status === "escrowed"
      ? "Locked until the studio approves"
      : escrowOrder.status === "approved"
        ? escrowPass && escrowPass.expiresAt > 0
          ? escrowPass.active
            ? `Active · expires ${formatUtcDateTime(escrowPass.expiresAt)} UTC`
            : `Expired on ${formatUtcDateTime(escrowPass.expiresAt)} UTC`
          : "Active"
        : "Not granted"
    : "";

  const badgeKey: "waiting" | "active" | "closed" =
    escrowOrder?.status === "approved" && escrowPass?.active !== false
      ? isTestStudio
        ? "waiting"
        : "active"
      : escrowOrder?.status === "escrowed"
        ? "waiting"
        : "closed";

  const cardStatus: DemoOrderStatus =
    escrowOrder?.status === "approved"
      ? escrowPass?.active === false
        ? "declined"
        : "active"
      : escrowOrder?.status === "escrowed"
        ? "paid_awaiting_approval"
        : "declined";

  const StateIcon =
    escrowOrder?.status === "approved"
      ? IdentificationBadgeIcon
      : escrowOrder?.status === "escrowed"
        ? HourglassIcon
        : WarningOctagonIcon;

  const shortId = orderId.length > 20 ? `${orderId.slice(0, 12)}…${orderId.slice(-6)}` : orderId;

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Receipt">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <span className="gr-eyebrow gr-mono" style={{ justifySelf: "center" }}>
            /r/{shortId}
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
            { label: shortId },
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
              Reading escrow order <span className="gr-mono">{shortId}</span> from Stellar Testnet.
            </p>
          </div>
        ) : readError ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span className="gr-state" data-state="closed">
                <WarningOctagonIcon size={16} weight="regular" aria-hidden="true" />
                Status unavailable
              </span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Can&rsquo;t check right now
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              {studioConfig.address ? (
                <>
                  We could not reach Stellar Testnet to read order{" "}
                  <span className="gr-mono">{shortId}</span>. Retrying automatically every 5
                  seconds. Access is never shown as active or inactive when a check fails.
                </>
              ) : (
                <>
                  The studio address (<span className="gr-mono">VITE_STUDIO_STELLAR_ADDRESS</span>)
                  is not configured, so order <span className="gr-mono">{shortId}</span> cannot be
                  checked right now.
                </>
              )}
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              {studioConfig.address && (
                <button
                  type="button"
                  className="gr-btn-copper"
                  onClick={() => void loadEscrowOrder(false)}
                >
                  Try again
                </button>
              )}
              <a
                href={STELLAR_EXPERT_CONTRACT_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-inline-link"
              >
                View contract on stellar.expert{" "}
                <ArrowSquareOutIcon size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : invalidOrder ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span className="gr-state" data-state="closed">
                <WarningOctagonIcon size={16} weight="regular" aria-hidden="true" />
                Invalid order
              </span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              This isn&rsquo;t a Grantis pass order
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              Order <span className="gr-mono">{shortId}</span> wasn&rsquo;t paid with exactly 10
              Circle test USDC, so we don&rsquo;t show it as a studio pass.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">
                Open /@studio
              </Link>
              <a
                href={STELLAR_EXPERT_CONTRACT_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-inline-link"
              >
                View contract on stellar.expert{" "}
                <ArrowSquareOutIcon size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : pendingConfirming ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span className="gr-state" data-state="waiting">
                <HourglassIcon size={16} weight="regular" aria-hidden="true" />
                Still confirming
              </span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Payment sent, still confirming. Don&rsquo;t pay again.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              We saved order <span className="gr-mono">{shortId}</span> and are checking Stellar
              Testnet every 5 seconds until it appears.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className="gr-btn-copper" onClick={copyLink}>
                {copied ? <CheckIcon size={15} weight="regular" /> : <CopyIcon size={15} weight="regular" />}
                {copied ? "Copied receipt link" : "Copy receipt link"}
              </button>
              <a
                href={STELLAR_EXPERT_CONTRACT_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-inline-link"
              >
                Escrow contract (stellar.expert){" "}
                <ArrowSquareOutIcon size={13} aria-hidden="true" />
              </a>
              {resolvedOpenTxHash && (
                <a
                  href={stellarExpertTxUrl(resolvedOpenTxHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="gr-inline-link"
                >
                  Payment tx <ArrowSquareOutIcon size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        ) : notFound || !escrowOrder ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              Receipt not found.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
              Order <span className="gr-mono">{shortId}</span> was not found on the Stellar escrow
              contract.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">
                Open /@studio
              </Link>
              <a
                href={STELLAR_EXPERT_CONTRACT_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-inline-link"
              >
                View contract on stellar.expert{" "}
                <ArrowSquareOutIcon size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : (
          <>
            <QrPassCard
              key={`${orderId}-${cardStatus}-${escrowOrder.status === "refunded" ? (isExpiredRefund ? "expired" : "declined") : "none"}`}
              orderId={orderId}
              handle={isTestStudio ? "test-studio" : "studio"}
              isTestStudio={isTestStudio}
              buyerWallet={escrowOrder.beneficiary}
              status={cardStatus}
              refundKind={
                escrowOrder.status === "refunded"
                  ? isExpiredRefund
                    ? "expired"
                    : "declined"
                  : undefined
              }
              sourceChainLabel="Stellar Testnet"
              amountUsdc="10"
              isDemo={false}
              passExpiresAt={
                escrowPass?.expiresAt
                  ? new Date(escrowPass.expiresAt * 1000).toISOString()
                  : null
              }
              onRefreshOrder={() => loadEscrowOrder(true)}
              onCustomLiveCheck={handleCustomLiveCheck}
            />

            <div className="gr-plate" data-level="2" style={{ padding: 28, marginTop: 18 }}>
              <div className="gr-demo-banner">
                {isTestStudio
                  ? "Test studio · this payment is for a wallet other than the official @studio"
                  : "Live escrow order · read directly from Stellar Testnet"}
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 12,
                }}
              >
                <span className="gr-eyebrow gr-mono">{shortId}</span>
                <span className="gr-state" data-state={badgeKey}>
                  <StateIcon size={16} weight="regular" aria-hidden="true" />
                  {headline}
                </span>
              </div>

              <h1 className="gr-display gr-display-md" style={{ marginBottom: 8 }}>
                {headline}
              </h1>
              <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
                {escrowOrder.status === "escrowed"
                  ? isPastDeadline
                    ? "The 24-hour approval deadline has passed. Anyone can claim the full 10 USDC refund back to the buyer wallet."
                    : "Your 10 USDC is held in escrow on Stellar Testnet. The pass stays locked until the studio approves. Refreshing automatically every 5 seconds."
                  : escrowOrder.status === "approved"
                    ? "The studio approved this order. The 10 USDC was released to the studio and your 30-day pass is recorded on Stellar Testnet."
                    : isExpiredRefund
                      ? "The approval deadline passed without studio approval. The full 10 USDC was returned to the buyer wallet and no pass was granted."
                      : "The studio declined this order. The full 10 USDC was returned to the buyer wallet and no pass was granted."}
              </p>

              <dl className="gr-receipt-dl">
                <div className="gr-receipt-dl-row">
                  <dt>Payment</dt>
                  <dd>{paymentText}</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Access</dt>
                  <dd>{accessText}</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Approval deadline</dt>
                  <dd style={{ fontSize: 13 }}>
                    {formatUtcDateTime(escrowOrder.approvalDeadline)} UTC
                  </dd>
                </div>
              </dl>

              {actionMessage && (
                <div
                  role="status"
                  style={{
                    marginTop: 14,
                    padding: "10px 12px",
                    border: "1px solid #39362e",
                    background: "#151411",
                    color: "#e8d2ad",
                    fontSize: 13,
                  }}
                >
                  {actionMessage}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  style={{
                    marginTop: 14,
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

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}>
                {isPastDeadline && (
                  <button
                    type="button"
                    className="gr-btn-copper"
                    disabled={claimingRefund}
                    onClick={() => void handleClaimRefund()}
                  >
                    {claimingRefund ? "Sending…" : "Send the refund"}
                  </button>
                )}
                <button
                  type="button"
                  className={isPastDeadline ? "gr-btn-ghost" : "gr-btn-copper"}
                  onClick={copyLink}
                >
                  {copied ? <CheckIcon size={15} weight="regular" /> : <CopyIcon size={15} weight="regular" />}
                  {copied ? "Copied receipt link" : "Copy receipt link"}
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 16,
                  flexWrap: "wrap",
                  marginTop: 18,
                  fontSize: 13,
                }}
              >
                <a
                  href={STELLAR_EXPERT_CONTRACT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="gr-inline-link"
                >
                  Escrow contract (stellar.expert){" "}
                  <ArrowSquareOutIcon size={13} aria-hidden="true" />
                </a>
                {resolvedOpenTxHash && (
                  <a
                    href={stellarExpertTxUrl(resolvedOpenTxHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="gr-inline-link"
                  >
                    Payment tx <ArrowSquareOutIcon size={13} aria-hidden="true" />
                  </a>
                )}
                {resolvedOutcomeTxHash && (
                  <a
                    href={stellarExpertTxUrl(resolvedOutcomeTxHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="gr-inline-link"
                  >
                    {escrowOrder.status === "approved" ? "Approval tx" : "Refund tx"}{" "}
                    <ArrowSquareOutIcon size={13} aria-hidden="true" />
                  </a>
                )}
              </div>

              <details
                style={{
                  marginTop: 22,
                  padding: "12px 14px",
                  border: "1px solid #39362e",
                  borderRadius: "2px",
                  background: "#0e0e0c",
                }}
              >
                <summary
                  style={{
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 500,
                    color: "#e8d2ad",
                  }}
                >
                  Verify code, hashes, and technical details
                </summary>
                <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                  <dl className="gr-receipt-dl" style={{ margin: 0 }}>
                    <div className="gr-receipt-dl-row">
                      <dt>Order key</dt>
                      <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{escrowOrder.orderKeyHex}</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Escrow contract</dt>
                      <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{ESCROW_CONTRACT_ID}</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Buyer / beneficiary</dt>
                      <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{escrowOrder.beneficiary}</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Studio</dt>
                      <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{escrowOrder.studio}</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Exact units</dt>
                      <dd className="gr-mono">{escrowOrder.amountUnits.toString()} stroops (7 decimals)</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Opened at</dt>
                      <dd style={{ fontSize: 13 }}>{formatUtcDateTime(escrowOrder.openedAt)} UTC</dd>
                    </div>
                    {escrowOrder.resolvedAt > 0 && (
                      <div className="gr-receipt-dl-row">
                        <dt>Resolved at</dt>
                        <dd style={{ fontSize: 13 }}>{formatUtcDateTime(escrowOrder.resolvedAt)} UTC</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </details>

              <p style={{ margin: "16px 0 0", fontSize: 12, color: "var(--ink-muted)" }}>
                Anyone with this link can view this receipt. It cannot grant access by itself.
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export function PublicReceiptPage(props: PublicReceiptPageProps) {
  if (props.orderId.startsWith(CROSS_CHAIN_PREFIX)) {
    return <CrossChainReceiptPage orderId={props.orderId} onNavigate={props.onNavigate} />;
  }
  if (props.orderId.startsWith("esc_")) {
    return <EscrowReceiptPage {...props} />;
  }
  return <ApiOrDemoReceiptPage orderId={props.orderId} onNavigate={props.onNavigate} />;
}

function ApiOrDemoReceiptPage({ orderId, onNavigate }: { orderId: string; onNavigate: (to: string) => void }) {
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
                {order.status === "paid_awaiting_approval"
                  ? "Paid, waiting for approval"
                  : order.status === "active"
                    ? "Approved, you can enter"
                    : order.status === "confirming"
                      ? "Waiting for payment"
                      : order.status === "declined"
                        ? "Declined, refund pending"
                        : statusHeadline(order.status)}
              </h1>
              <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
                {order.status === "paid_awaiting_approval"
                  ? "We received your 10 USDC. The studio has not approved your pass yet, so you cannot enter right now. You do not need to pay again."
                  : order.status === "active"
                    ? "Your 30-day pass is active for this order. If the expiry date is more than 30 days out, two 30-day passes were added together on your wallet."
                    : order.status === "confirming"
                      ? "We are waiting for your 10 USDC payment to finish arriving before the studio can review your order."
                      : order.status === "declined"
                        ? "The studio declined this order. Your pass was not turned on. Refunds for non-Stellar chains are not automatic yet."
                        : order.note ?? "Check the status details below."}
              </p>

              <dl className="gr-receipt-dl">
                <div className="gr-receipt-dl-row">
                  <dt>Payment</dt>
                  <dd>
                    {order.status === "confirming"
                      ? "Waiting for 10 USDC"
                      : order.sourceChainLabel
                        ? `10 USDC received (paid via ${order.sourceChainLabel})`
                        : "10 USDC received on Stellar"}
                  </dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Access</dt>
                  <dd>
                    {order.status === "active"
                      ? "Active 30-day pass"
                      : order.status === "paid_awaiting_approval"
                        ? "Locked until the studio approves"
                        : order.status === "declined"
                          ? "Not granted"
                          : "Waiting for payment first"}
                  </dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Last updated</dt>
                  <dd style={{ fontSize: 13 }}>
                    {new Date(order.updatedAt).toLocaleString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </dd>
                </div>
              </dl>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}>
                <button type="button" className="gr-btn-copper" onClick={copyLink}>
                  {copied ? <CheckIcon size={15} weight="regular" /> : <CopyIcon size={15} weight="regular" />}
                  {copied ? "Copied receipt link" : "Copy receipt link"}
                </button>
              </div>

              <details
                style={{
                  marginTop: 22,
                  padding: "12px 14px",
                  border: "1px solid #39362e",
                  borderRadius: "2px",
                  background: "#0e0e0c",
                }}
              >
                <summary
                  style={{
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 500,
                    color: "#e8d2ad",
                  }}
                >
                  Verify code, hashes, and technical details
                </summary>
                <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                  <dl className="gr-receipt-dl" style={{ margin: 0 }}>
                    <div className="gr-receipt-dl-row">
                      <dt>Order ID</dt>
                      <dd className="gr-mono">{order.orderId}</dd>
                    </div>
                    <div className="gr-receipt-dl-row">
                      <dt>Recipient wallet</dt>
                      <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{order.buyerWallet}</dd>
                    </div>
                    {order.sourceChainLabel && (
                      <div className="gr-receipt-dl-row">
                        <dt>Source chain</dt>
                        <dd className="gr-mono">
                          {order.sourceChainLabel}
                          {order.sourceChainId ? ` (${order.sourceChainId})` : ""}
                        </dd>
                      </div>
                    )}
                    <div className="gr-receipt-dl-row">
                      <dt>Exact units</dt>
                      <dd className="gr-mono">{order.amountUsdc} USDC → {order.stellarAmountUsdc} USDC (Stellar)</dd>
                    </div>
                  </dl>

                  {(order.stellarTxUrl || order.approvalTxUrl || order.fujiTxUrl) && (
                    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingTop: 10, borderTop: "1px solid #39362e" }}>
                      {order.stellarTxUrl && (
                        <a href={order.stellarTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                          Payment tx (Stellar) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                        </a>
                      )}
                      {order.approvalTxUrl && (
                        <a href={order.approvalTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                          Approval tx (Stellar) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                        </a>
                      )}
                      {order.fujiTxUrl && (
                        <a href={order.fujiTxUrl} target="_blank" rel="noreferrer" className="gr-inline-link">
                          Pass delivery tx (Fuji) <ArrowSquareOutIcon size={13} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}

                  <div>
                    <Link to="/docs" onNavigate={onNavigate} className="gr-inline-link" style={{ fontSize: 12.5 }}>
                      Read how receipts and hashes are verified in Docs
                    </Link>
                  </div>
                </div>
              </details>

              <p style={{ margin: "16px 0 0", fontSize: 12, color: "var(--ink-muted)" }}>
                Anyone with this link can view this receipt. It cannot grant access by itself.
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
