import { ArrowRightIcon } from "@phosphor-icons/react";
import { Gate, type Ending } from "../landing/Gate";
import { Glass } from "../landing/Glass";
import { Swap } from "../landing/Swap";
import { Link } from "../routing/router";
import type { OrderRow } from "../state/orderList";
import { shortAddress } from "./WalletMenu";
import { canApprove, facts, isFromMe, isGift, isOverdue, isWaiting, mayNeedCollecting, type Side } from "./orderText";

export type Decision = "approve" | "decline" | "send-back";

function ending(order: OrderRow): Ending {
  if (order.status === "approved") return "approved";
  if (order.status === "held") return "held";
  return order.resolvedAt > order.deadline ? "expired" : "declined";
}

/** One order, as the door from the landing page. Here the buttons are real. */
export function OrderCard({
  order,
  side,
  now,
  mine,
  silent,
  sample,
  busy,
  problem,
  onDecide,
  onNavigate,
}: {
  order: OrderRow;
  side: Side;
  now: number;
  /** The visitor's own wallets. */
  mine: string[];
  /** This wallet signs without asking, so don't promise a prompt. */
  silent: boolean;
  sample: boolean;
  /** What we're waiting for, if anything. */
  busy: string | null;
  problem: string | null;
  onDecide: (decision: Decision) => void;
  onNavigate: (to: string) => void;
}) {
  const other = side === "studio" ? order.buyer : order.studio;
  const deciding = side === "studio" && isWaiting(order, now);
  const overdue = isOverdue(order, now);

  return (
    <Glass radius={28} depth={28} bend={64} blur={6} className="lg-receipt ap-card" aria-label="Selected order" role="region">
      <div className="lg-receipt-head">
        <span>{shortAddress(other)}</span>
        <span>{order.amount} USDC</span>
      </div>
      <Gate ending={ending(order)} amount={order.amount} />
      <dl className="lg-receipt-rows" aria-live="polite">
        {facts(order, side, now, mine).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd data-granted={(order.status === "approved" && label === "Access") || undefined}>
              <Swap>{value}</Swap>
            </dd>
          </div>
        ))}
        {isGift(order) && (
          <div>
            <dt>{isFromMe(order, mine) ? "Pass for" : "Paid by"}</dt>
            <dd>{shortAddress(isFromMe(order, mine) ? order.buyer : order.payer)}</dd>
          </div>
        )}
      </dl>

      {deciding && (
        <div className="lg-row ap-decide">
          {canApprove(order, now) && (
            <button type="button" className="lg-btn lg-btn-gold" disabled={Boolean(busy)} onClick={() => onDecide("approve")}>
              Approve
            </button>
          )}
          <button type="button" className="lg-btn" disabled={Boolean(busy)} onClick={() => onDecide("decline")}>
            Decline
          </button>
        </div>
      )}
      {overdue && (
        <div className="lg-row ap-decide">
          <button type="button" className="lg-btn lg-btn-gold" disabled={Boolean(busy)} onClick={() => onDecide("send-back")}>
            Send the refund
          </button>
        </div>
      )}

      <p className="lg-receipt-note" role={problem ? "alert" : "status"} data-problem={problem ? "" : undefined}>
        {problem ??
          busy ??
          (sample
            ? "A sample order. No money moves."
            : deciding
              ? silent
                ? "Signed by your test wallet, straight away."
                : "Your wallet will ask you to confirm."
              : overdue
                ? "Anyone can do this, and it needs no wallet."
                : mayNeedCollecting(order, side)
                  ? "Not in your wallet yet? Collect it from the receipt."
                  : "Read live from Stellar.")}
      </p>
      <Link to={`/r/${order.id}`} onNavigate={onNavigate} className="lg-link ap-open">
        Open the receipt
        <ArrowRightIcon size={13} aria-hidden="true" />
      </Link>
    </Glass>
  );
}
