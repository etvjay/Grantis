import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowsClockwiseIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  ShieldCheckIcon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import type { DemoOrderStatus } from "../state/demoOrders";
import { formatCardAmountUsdc } from "../state/escrowRules";

export type LiveAccessState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "active"; expiresAt?: string | null }
  | { kind: "inactive" }
  | { kind: "unavailable"; reason: string };

interface QrPassCardProps {
  orderId: string;
  handle: string;
  buyerWallet: string;
  status: DemoOrderStatus;
  refundKind?: "declined" | "expired";
  sourceChainLabel?: string;
  amountUsdc: string;
  isDemo: boolean;
  /** Approved by a wallet other than the official studio, so it must never look like entry. */
  isTestStudio?: boolean;
  passExpiresAt?: string | null;
  apiBase?: string;
  onRefreshOrder: () => Promise<void> | void;
  onCustomLiveCheck?: () => Promise<LiveAccessState>;
}

export function QrPassCard({
  orderId,
  handle,
  buyerWallet,
  status,
  refundKind,
  sourceChainLabel,
  amountUsdc,
  isDemo,
  isTestStudio = false,
  passExpiresAt,
  apiBase,
  onRefreshOrder,
  onCustomLiveCheck,
}: QrPassCardProps) {
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/r/${encodeURIComponent(orderId)}`
      : `https://usegrantis.vercel.app/r/${encodeURIComponent(orderId)}`;

  const [qrSvg, setQrSvg] = useState<string>("");
  const [liveCheck, setLiveCheck] = useState<LiveAccessState>({ kind: "idle" });

  const effectiveUnavailable =
    status === "unavailable_503" || liveCheck.kind === "unavailable";
  const effectiveActive =
    !effectiveUnavailable &&
    (liveCheck.kind === "active" ||
      (liveCheck.kind !== "inactive" && status === "active"));

  const cardTone: "sage" | "copper" | "crimson" = effectiveUnavailable
    ? "crimson"
    : effectiveActive && !isTestStudio
      ? "sage"
      : "copper";

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(shareUrl, {
      type: "svg",
      width: 160,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#080B0F",
        light: "#F5F2EB",
      },
    })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  async function handleLiveCheck() {
    if (onCustomLiveCheck) {
      setLiveCheck({ kind: "checking" });
      try {
        const result = await onCustomLiveCheck();
        setLiveCheck(result);
      } catch {
        setLiveCheck({
          kind: "unavailable",
          reason: "Can't check right now",
        });
      }
      return;
    }

    await onRefreshOrder();

    if (!apiBase || isDemo) {
      setLiveCheck(
        status === "active"
          ? { kind: "active", expiresAt: passExpiresAt }
          : status === "unavailable_503"
            ? { kind: "unavailable", reason: "Simulated HTTP 503 access_unavailable" }
            : { kind: "inactive" },
      );
      return;
    }

    setLiveCheck({ kind: "checking" });
    try {
      const res = await fetch(
        `${apiBase}/v1/access/${encodeURIComponent(buyerWallet)}`,
        { headers: { accept: "application/json" } },
      );
      if (res.status === 503) {
        setLiveCheck({
          kind: "unavailable",
          reason: "HTTP 503 access_unavailable · fail-closed",
        });
        return;
      }
      if (!res.ok) {
        setLiveCheck({
          kind: "unavailable",
          reason: `HTTP ${res.status} · cannot verify right now`,
        });
        return;
      }
      const data = (await res.json()) as {
        active?: boolean;
        expiresAt?: string | null;
      };
      if (data.active) {
        setLiveCheck({
          kind: "active",
          expiresAt: data.expiresAt ?? passExpiresAt,
        });
      } else {
        setLiveCheck({ kind: "inactive" });
      }
    } catch {
      setLiveCheck({
        kind: "unavailable",
        reason: "Network error · cannot verify right now",
      });
    }
  }

  const label = effectiveUnavailable
    ? "Cannot verify · HTTP 503"
    : effectiveActive
      ? isTestStudio
        ? "Test pass · not for @studio"
        : "Active 30-day pass"
      : refundKind
        ? "Refunded · no pass issued"
        : status === "paid_awaiting_approval"
          ? "Receipt only · not a pass"
          : status === "confirming"
            ? "Unpaid receipt · not a pass"
            : status === "approved_delivering"
              ? "Delivering · not yet active"
              : "No pass issued";

  const headline = effectiveUnavailable
    ? "Access check unavailable"
    : effectiveActive
      ? isTestStudio
        ? "Test pass only"
        : "Verified active pass"
      : refundKind === "expired"
        ? "Expired, money returned"
        : refundKind === "declined"
          ? "Declined, money returned"
          : status === "paid_awaiting_approval"
            ? "Paid · awaiting approval"
            : status === "confirming"
              ? "Awaiting payment"
              : status === "approved_delivering"
                ? "Approval dispatched"
                : status === "declined"
                  ? "Order declined"
                  : "Order closed";

  const subtext = effectiveUnavailable
    ? "Grantis fails closed. An unavailable check is never treated as false or active."
    : effectiveActive
      ? isTestStudio
        ? "A test wallet approved this order, not the official @studio. Don’t let anyone in with it."
        : "Scan on any phone to reopen this live receipt and verify the 30-day pass status."
      : refundKind === "expired"
        ? "The 24-hour approval deadline passed. The full 10 USDC was returned to the buyer and no pass was granted."
        : refundKind === "declined"
          ? "The studio declined this order. The full 10 USDC was returned to the buyer and no pass was granted."
          : status === "paid_awaiting_approval"
            ? "Payment arrived on Stellar Testnet, but this QR code will not grant entry until the studio approves."
            : status === "declined"
              ? "This order was declined and no pass was granted. This QR code opens the receipt only."
              : "This QR code opens the live order receipt. It cannot grant access by itself.";

  const displayedAmount = formatCardAmountUsdc(amountUsdc);

  const displayedExpiry =
    (liveCheck.kind === "active" && liveCheck.expiresAt) || passExpiresAt || null;

  const isStackedPass = (() => {
    if (!effectiveActive || !displayedExpiry) return false;
    const ms = Date.parse(displayedExpiry) - Date.now();
    return Number.isFinite(ms) && ms > 35 * 24 * 60 * 60 * 1000;
  })();

  const formattedExpiry = displayedExpiry
    ? new Date(displayedExpiry).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : null;

  const BadgeIcon = effectiveUnavailable
    ? WarningOctagonIcon
    : effectiveActive
      ? IdentificationBadgeIcon
      : HourglassIcon;

  return (
    <section
      className="gr-qr-pass"
      data-tone={cardTone}
      aria-label="Real-time QR pass card"
    >
      <div className="gr-qr-pass-frame">
        <div
          className="gr-qr-code-box"
          role="img"
          aria-label={`QR code linking to ${shareUrl}`}
          dangerouslySetInnerHTML={qrSvg ? { __html: qrSvg } : undefined}
        />
        <span className="gr-qr-caption gr-mono">{label}</span>
      </div>

      <div className="gr-qr-pass-body">
        <div className="gr-qr-pass-top">
          <span className="gr-qr-pill" data-tone={cardTone}>
            <BadgeIcon size={14} weight="regular" aria-hidden="true" />
            {label}
          </span>
          <span className="gr-mono gr-qr-order" title={orderId}>
            @{handle} ·{" "}
            {orderId.length > 20
              ? `${orderId.slice(0, 12)}…${orderId.slice(-6)}`
              : orderId}
          </span>
        </div>

        <h2 className="gr-display gr-qr-title">{headline}</h2>
        <p className="gr-qr-sub">{subtext}</p>

        <div className="gr-qr-meta">
          <div>
            <span>Amount</span>
            <strong className="gr-mono gr-tabular">{displayedAmount} USDC</strong>
          </div>
          <div>
            <span>{sourceChainLabel ? "Origin chain" : "Settled on"}</span>
            <strong>{sourceChainLabel || "Stellar Testnet"}</strong>
          </div>
          <div>
            <span>{effectiveActive ? "Pass expires" : "Recipient"}</span>
            <strong className="gr-mono">
              {effectiveActive
                ? formattedExpiry
                  ? `${formattedExpiry}${isStackedPass ? " (stacked)" : ""}`
                  : "30 days from approval"
                : `${buyerWallet.slice(0, 6)}…${buyerWallet.slice(-4)}`}
            </strong>
          </div>
        </div>

        <div className="gr-qr-actions">
          <button
            type="button"
            className="gr-btn-ghost"
            onClick={() => void handleLiveCheck()}
            disabled={liveCheck.kind === "checking"}
          >
            <ArrowsClockwiseIcon size={14} weight="regular" aria-hidden="true" />
            {liveCheck.kind === "checking" ? "Checking…" : "Check again"}
          </button>

          <span className="gr-qr-live-note">
            <ShieldCheckIcon size={13} weight="regular" aria-hidden="true" />
            {liveCheck.kind === "checking"
              ? onCustomLiveCheck
                ? "Checking Stellar Testnet…"
                : "Querying /v1/access…"
              : liveCheck.kind === "active"
                ? onCustomLiveCheck
                  ? "Verified live on Stellar Testnet"
                  : "Verified live via GET /v1/access"
                : liveCheck.kind === "inactive"
                  ? refundKind
                    ? "Live check: refunded · no pass granted"
                    : isDemo
                      ? "Demo preview · awaiting approval"
                      : "Live check: no active pass yet"
                  : liveCheck.kind === "unavailable"
                    ? liveCheck.reason
                    : isDemo
                      ? "Demo data · scan opens receipt link"
                      : onCustomLiveCheck
                        ? "Live escrow receipt · no wallet needed to view"
                        : "Live receipt · scan opens real-time check"}
          </span>
        </div>
      </div>
    </section>
  );
}
