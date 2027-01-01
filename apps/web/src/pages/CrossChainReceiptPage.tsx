import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import {
  CROSS_CHAIN_ESCROW_CONTRACT_ID,
  SOURCE_CHAINS,
  type CrossChainOrder,
  type OrderTransactions,
  type Pass,
  type RefundDelivery,
  type SourceChain,
} from "@grantis-stellar/sdk/escrow";
import { RouteBreadcrumbs } from "../components/AppHeader";
import type { Wallets } from "../app/useWallets";
import { AnswerAsStudio } from "../components/AnswerAsStudio";
import { SignatureCheck } from "../components/SignatureCheck";
import { Link } from "../routing/router";
import {
  CROSS_CHAIN_PREFIX,
  loadCrossChainRecords,
  readPaymentFromLink,
  saveCrossChainRecord,
} from "../state/crossChainStore";
import {
  TEN_USDC,
  formatStellarEscrowError,
  formatUtcDateTime,
  getConfiguredStudioStellarAddress,
  stellarExpertTxUrl,
} from "../state/escrowStore";
import { deliverPayment, sendOverdueRefund } from "../wallets/courier";
import { crossChainEscrow } from "../wallets/escrowClient";
import { connectEvmWallet, sendEvmCall, waitForEvmReceipt } from "../wallets/evmWallet";

const CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${CROSS_CHAIN_ESCROW_CONTRACT_ID}`;
const KEY_RE = /^[0-9a-f]{64}$/;

type View =
  | { stage: "checking" }
  | { stage: "unreachable" }
  | { stage: "unknown" }
  /** Paid on the other chain. Circle hasn't confirmed it yet. */
  | { stage: "travelling"; chain: SourceChain; payTx: string }
  /** Confirmed. This page is bringing it into escrow. */
  | { stage: "arriving"; chain: SourceChain; payTx: string }
  | {
      stage: "order";
      order: CrossChainOrder;
      txs: OrderTransactions;
      payTx?: string;
      pass: Pass | null;
      refund: RefundDelivery | null;
    };

const usdc = (units: bigint) => {
  // Whole cents, unless that would round a tiny payment up into something it isn't.
  const value = Number(units) / 1e7;
  return `${value < 0.01 ? value : (Math.floor(value * 100) / 100).toString()} USDC`;
};

function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="gr-inline-link">
      {children} <ArrowSquareOutIcon size={13} aria-hidden="true" />
    </a>
  );
}

/** Everything the page says about an order, decided in one place from what the contract returned. */
function describe(view: Extract<View, { stage: "order" }>, now: number, official: boolean) {
  const { order, pass, refund } = view;
  const amount = usdc(order.amount);
  const chain = order.chain?.name ?? "the buyer’s chain";
  // Only the official studio's price is known here. Anyone else can charge what they like.
  const short = order.studio === getConfiguredStudioStellarAddress().address && order.amount < TEN_USDC;
  if (order.status === "held") {
    const late = now > order.deadline;
    return {
      badge: "waiting" as const,
      title: late ? "The studio ran out of time" : "Paid, waiting for the studio",
      body: late
        ? `Nobody answered within 24 hours. Send the full ${amount} back to the buyer’s wallet on ${chain}. Anyone can do this, and it’s free.`
        : short
          ? `Only ${amount} arrived, and a pass costs 10. The studio can send it back now, or anyone can after 24 hours.`
          : `The ${amount} is held in escrow on Stellar. If the studio declines, or doesn’t answer in time, all of it goes back to the same wallet on ${chain}.`,
      payment: `${amount} held in escrow`,
      access: late ? "No pass was issued" : "No pass yet. The studio decides",
    };
  }
  if (order.status === "approved") {
    const until = pass ? `${formatUtcDateTime(pass.expiresAt)} UTC` : null;
    return {
      badge: pass?.active === false ? ("closed" as const) : official ? ("active" as const) : ("waiting" as const),
      // A test studio's yes must never look like entry to the real one.
      title: official ? "Approved. The buyer is in" : "Approved by a test studio",
      body: `One Stellar transaction paid the studio ${amount} and started the pass for the wallet that paid on ${chain}.`,
      payment: `${amount} paid to the studio`,
      access: !until ? "Pass issued" : pass?.active ? `Active until ${until}` : `Ended ${until}`,
    };
  }
  const why = order.resolvedAt > order.deadline ? "The studio didn’t answer in time" : "The studio declined";
  const delivered = refund?.state === "delivered";
  return {
    badge: "closed" as const,
    title: delivered ? "Refunded in full" : "The refund is on its way back",
    body: delivered
      ? `${why}, and the full ${amount} is back in the buyer’s wallet on ${chain}.`
      : refund?.state === "ready"
        ? `${why}. The ${amount} has left Stellar and is ready to collect on ${chain}. It can only land in the wallet that paid.`
        : `${why}. The ${amount} has left Stellar. Circle is confirming it, usually in under a minute.`,
    payment: delivered ? `${amount} returned on ${chain}` : `${amount} returning to ${chain}`,
    access: "No pass was issued",
  };
}

export function CrossChainReceiptPage({
  orderId,
  onNavigate,
  wallets,
}: {
  orderId: string;
  onNavigate: (to: string) => void;
  wallets: Wallets;
}) {
  const orderKey = orderId.slice(CROSS_CHAIN_PREFIX.length);
  const studio = getConfiguredStudioStellarAddress().address;
  const [view, setView] = useState<View>({ stage: "checking" });
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (!KEY_RE.test(orderKey)) return setView({ stage: "unknown" });
    if (running.current) return;
    running.current = true;
    try {
      setNow(Math.floor(Date.now() / 1000));
      const saved = loadCrossChainRecords().find((r) => r.orderKey === orderKey);
      const payment = readPaymentFromLink(window.location.search) ?? saved ?? null;
      const order = await crossChainEscrow.getOrder(orderKey);

      if (!order) {
        if (!payment) return setView({ stage: "unknown" });
        const { chain, payTx } = payment;
        const transfer = await crossChainEscrow.getTransfer(chain, payTx);
        if (transfer.state === "waiting") return setView({ stage: "travelling", chain, payTx });
        setView({ stage: "arriving", chain, payTx });
        try {
          const opened = await deliverPayment(transfer);
          saveCrossChainRecord({ orderKey: opened.orderKey, chain, payTx });
          if (opened.orderKey !== orderKey) onNavigate(`/r/${CROSS_CHAIN_PREFIX}${opened.orderKey}`);
        } catch (error) {
          // Another open tab, or the studio's, may have brought it in a moment earlier.
          if (!(await crossChainEscrow.getOrder(orderKey))) throw error;
        }
        window.setTimeout(() => void refresh(), 0);
        return;
      }

      const txs = await crossChainEscrow.getTransactions(orderKey).catch((): OrderTransactions => ({}));
      const refundTx = txs.refund ?? saved?.refundTx;
      if (refundTx && saved && refundTx !== saved.refundTx) saveCrossChainRecord({ orderKey, refundTx });
      const [pass, refund] = await Promise.all([
        order.status === "approved" ? crossChainEscrow.getPass(order.studio, order.buyer) : null,
        order.status === "refunded" && refundTx && order.chain
          ? crossChainEscrow.getRefund(order.chain.key, refundTx)
          : null,
      ]);
      setView({ stage: "order", order, txs: { ...txs, refund: refundTx }, payTx: payment?.payTx, pass, refund });
    } catch {
      // Never show a guess. Keep an order we have already read, otherwise say we can't check.
      setView((v) => (v.stage === "order" ? v : { stage: "unreachable" }));
    } finally {
      running.current = false;
    }
  }, [onNavigate, orderKey]);

  const settled =
    view.stage === "unknown" ||
    (view.stage === "order" &&
      (view.order.status === "approved" ||
        (view.order.status === "refunded" && (!view.refund || view.refund.state === "delivered"))));

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (settled) return;
    const timer = window.setInterval(() => void refresh(), 6_000);
    return () => window.clearInterval(timer);
  }, [refresh, settled]);

  async function act(label: string, work: () => Promise<void>) {
    setProblem(null);
    setBusy(label);
    try {
      await work();
      await refresh();
    } catch (error) {
      setProblem(formatStellarEscrowError(error, "action"));
    } finally {
      setBusy(null);
    }
  }

  const sendBack = () =>
    act("Sending the refund…", async () => {
      const { txHash } = await sendOverdueRefund("crosschain", orderKey);
      saveCrossChainRecord({ orderKey, refundTx: txHash });
    });

  const collect = (refund: Extract<RefundDelivery, { state: "ready" }>, chain: SourceChain) =>
    act("Waiting for your wallet…", async () => {
      const { address } = await connectEvmWallet(chain);
      const hash = await sendEvmCall(address, chain, refund.collect);
      setBusy(`Confirming on ${SOURCE_CHAINS[chain].name}…`);
      await waitForEvmReceipt(hash);
    });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Nothing to do if the browser refuses.
    }
  }

  const shortId = `${orderId.slice(0, 13)}…${orderId.slice(-6)}`;
  const about = view.stage === "order" ? describe(view, now, view.order.studio === studio) : null;
  const late = view.stage === "order" && view.order.status === "held" && now > view.order.deadline;
  const chainInfo =
    view.stage === "order"
      ? view.order.chain
      : view.stage === "travelling" || view.stage === "arriving"
        ? SOURCE_CHAINS[view.chain]
        : null;
  const payTx = view.stage === "checking" || view.stage === "unknown" || view.stage === "unreachable" ? undefined : view.payTx;
  const Icon = about?.badge === "active" ? IdentificationBadgeIcon : about?.badge === "closed" ? WarningOctagonIcon : HourglassIcon;

  return (
    <div className="gr-page">
      <main className="gr-surface-narrow">
        <RouteBreadcrumbs
          items={[{ label: "Grantis", to: "/" }, { label: "Receipts", to: "/r" }, { label: shortId }]}
          backTo="/r"
          backLabel="Open another receipt"
          onNavigate={onNavigate}
        />

        <div className="gr-plate" data-level="2" style={{ padding: 28 }} aria-live="polite">
          {view.stage === "order" && about ? (
            <>
              <div className="gr-demo-banner">
                {view.order.studio === studio
                  ? `Paid from ${chainInfo?.name ?? "another chain"} · read live from Stellar testnet`
                  : "Test studio · this payment is for a wallet other than the official @studio"}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
                <span className="gr-eyebrow gr-mono">{shortId}</span>
                <span className="gr-state" data-state={about.badge}>
                  <Icon size={16} aria-hidden="true" />
                  {view.order.status === "held" ? "Held" : view.order.status === "approved" ? "Approved" : "Refunded"}
                </span>
              </div>
              <h1 className="gr-display gr-display-md" style={{ marginBottom: 8 }}>
                {about.title}
              </h1>
              <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
                {about.body}
              </p>
              <dl className="gr-receipt-dl">
                <div className="gr-receipt-dl-row">
                  <dt>Payment</dt>
                  <dd>{about.payment}</dd>
                </div>
                <div className="gr-receipt-dl-row">
                  <dt>Access</dt>
                  <dd>{about.access}</dd>
                </div>
                {view.order.status === "held" && (
                  <div className="gr-receipt-dl-row">
                    <dt>The studio has until</dt>
                    <dd style={{ fontSize: 13 }}>{formatUtcDateTime(view.order.deadline)} UTC</dd>
                  </div>
                )}
                <div className="gr-receipt-dl-row">
                  <dt>Buyer’s wallet</dt>
                  <dd className="gr-mono" style={{ wordBreak: "break-all" }}>{view.order.buyer}</dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
                {view.stage === "checking"
                  ? "Reading the receipt…"
                  : view.stage === "unreachable"
                    ? "Can’t check right now"
                    : view.stage === "unknown"
                      ? "Receipt not found"
                      : view.stage === "travelling"
                        ? "Payment sent. Don’t pay again"
                        : "Bringing it into escrow…"}
              </h1>
              <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 18 }}>
                {view.stage === "checking"
                  ? "Looking the order up on Stellar testnet."
                  : view.stage === "unreachable"
                    ? "Stellar or Circle didn’t answer, so we won’t guess. This page keeps trying every few seconds."
                    : view.stage === "unknown"
                      ? "No order has this number. If you have just paid, open the full link from the checkout: it carries the payment until it lands."
                      : view.stage === "travelling"
                        ? `Your USDC left ${chainInfo?.name} and Circle is confirming it. That usually takes ${chainInfo?.usualWait.fast}. You can close this page and come back with the same link.`
                        : "Circle confirmed your payment. It’s landing in the escrow contract on Stellar now."}
              </p>
            </>
          )}

          {(busy || problem) && (
            <div
              role={problem ? "alert" : "status"}
              style={{
                marginTop: 14,
                padding: "10px 12px",
                border: `1px solid ${problem ? "#8a4b3f" : "#39362e"}`,
                background: problem ? "#1c1311" : "#151411",
                color: problem ? "#f4cfc5" : "#e8d2ad",
                fontSize: 13,
              }}
            >
              {problem ?? busy}
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}>
            {view.stage === "order" && view.order.status === "held" && !late && (
              <AnswerAsStudio
                studio={view.order.studio}
                orderKey={view.order.orderKey}
                kind="crosschain"
                wallets={wallets}
                onDone={() => void refresh()}
              />
            )}
            {late && (
              <button type="button" className="gr-btn-copper" disabled={Boolean(busy)} onClick={() => void sendBack()}>
                Send the refund
              </button>
            )}
            {view.stage === "order" && view.refund?.state === "ready" && view.order.chain && (
              <button
                type="button"
                className="gr-btn-copper"
                disabled={Boolean(busy)}
                onClick={() => {
                  const { refund, order } = view;
                  if (refund?.state === "ready" && order.chain) void collect(refund, order.chain.key);
                }}
              >
                Collect {usdc(view.order.amount)} on {view.order.chain.name}
              </button>
            )}
            {view.stage === "unknown" ? (
              <Link to="/@northstar" onNavigate={onNavigate} className="gr-btn-copper">
                Visit Northstar
              </Link>
            ) : (
              <button type="button" className="gr-btn-ghost" onClick={() => void copyLink()}>
                {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                {copied ? "Copied" : "Copy receipt link"}
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 18, fontSize: 13 }}>
            {payTx && chainInfo && <Out href={`${chainInfo.explorer}/tx/${payTx}`}>{`Payment on ${chainInfo.name}`}</Out>}
            {view.stage === "order" && view.txs.pay && <Out href={stellarExpertTxUrl(view.txs.pay)}>Held on Stellar</Out>}
            {view.stage === "order" && view.txs.approve && <Out href={stellarExpertTxUrl(view.txs.approve)}>Approval</Out>}
            {view.stage === "order" && view.txs.refund && <Out href={stellarExpertTxUrl(view.txs.refund)}>Refund sent from Stellar</Out>}
            <Out href={CONTRACT_URL}>Escrow contract</Out>
          </div>
          {view.stage === "order" && <SignatureCheck key={view.order.status} receiptId={orderId} onNavigate={onNavigate} />}
          <p style={{ margin: "16px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
            Anyone with this link can view this receipt. It can’t open anything by itself.
          </p>
        </div>
      </main>
    </div>
  );
}
