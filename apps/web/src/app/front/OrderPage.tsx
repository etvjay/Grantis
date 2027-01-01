import { useCallback, useEffect, useState } from "react";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { STUDIO_CONTRACT_ID, orderCode, type Person, type RefundDelivery, type Studio, type StudioOrder, type StudioPass } from "@grantis-stellar/sdk/studio";
import { SignatureCheck } from "../../components/SignatureCheck";
import { Link } from "../../routing/router";
import { connectEvmWallet, sendEvmCall, waitForEvmReceipt } from "../../wallets/evmWallet";
import { courierClient } from "../desk/courier";
import { findOrder, problemText } from "../desk/client";
import { bringRefundHome } from "../desk/gasless";
import { useDesk } from "../desk/Desk";
import { CHANGED } from "../desk/sample";
import { canApprove } from "../desk/stats";
import { canSendBack, count, dayAndTime, isActive, needsPeople, promise, refundText, remaining, shortWallet, span, usdc } from "../desk/text";
import { CopyButton, OrderTag } from "../ui/bits";
import { PassArt } from "../ui/PassArt";
import { Quiet } from "./StudioPage";

interface View {
  order: StudioOrder;
  studio: Studio | null;
  pass: StudioPass | null;
  person: Person | null;
  hashes: { pay?: string; approve?: string; refund?: string; visits: string[] };
  refund: RefundDelivery | null;
}

const EXPLORER = "https://stellar.expert/explorer/testnet/tx/";

async function read(id: number): Promise<View | null> {
  const found = await findOrder(id);
  if (!found) return null;
  const { order, on } = found;
  const [studio, pass, person, hashes] = await Promise.all([
    on.getStudio(order.studio),
    order.passId ? on.getPass(order.passId) : null,
    on.getPerson(order.holder.address),
    on.getTransactions(order).catch(() => ({ visits: [] })) as Promise<View["hashes"]>,
  ]);
  const { chainKey } = order.payer;
  const refund = chainKey && hashes.refund ? await on.getRefund(chainKey, hashes.refund).catch(() => null) : null;
  return { order, studio, pass, person, hashes, refund };
}

/** One order, for anyone with its link. Payment and access are kept as two separate facts. */
export function OrderPage({ id }: { id: number }) {
  const desk = useDesk();
  const { go, me, wallets, wallet, now, mine } = desk;
  const [view, setView] = useState<View | null | "missing" | "failed">(null);
  const [collecting, setCollecting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      read(id).then(
        (v) => setView(v ?? "missing"),
        () => setView((now) => (now && typeof now === "object" ? now : "failed")),
      ),
    [id],
  );
  useEffect(() => {
    setView(null);
    void refresh();
    const soon = () => void refresh();
    const timer = window.setInterval(() => document.visibilityState === "visible" && soon(), 10_000);
    window.addEventListener(CHANGED, soon);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, soon);
    };
  }, [refresh]);

  const seen = view && typeof view === "object" ? view : null;
  const owed = seen?.order.status === "refunded" && seen.order.payer.kind === "evm" && seen.refund?.state !== "delivered";
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!owed) return;
    let live = true;
    void bringRefundHome(id).then((ok) => live && (ok ? refresh() : setStuck(true)));
    return () => {
      live = false;
    };
  }, [owed, id, refresh]);

  const code = orderCode(id);
  const pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
  if (view === null) {
    return (
      <main className="ws-public ws-narrow">
        <div className="ws-loading" role="status">
          <span className="lg-sr">Reading order {pretty} from Stellar</span>
          <i />
          <i />
        </div>
      </main>
    );
  }
  if (view === "missing" || view === "failed") {
    return (
      <Quiet title={view === "missing" ? `There’s no order ${pretty}` : "Can’t check right now"}>
        <p>{view === "missing" ? "Check the link. A receipt code has eight letters and numbers." : "Stellar didn’t answer, so we won’t guess what happened to this order."}</p>
        {view === "failed" && (
          <button type="button" className="lg-btn lg-btn-gold" onClick={() => void refresh()}>
            Try again
          </button>
        )}
      </Quiet>
    );
  }

  const { order, studio, pass, person, hashes, refund } = view;
  const place = studio?.title ?? shortWallet(order.studio);
  /** Nobody can answer these in the app any more, or come in with them. The money is still safe. */
  const old = order.contract !== STUDIO_CONTRACT_ID;
  const forMe = !old && wallet.includes(order.holder.address);
  const paidByMe = wallet.includes(order.payer.address);
  const studioHere = !old && wallets.testWallets.includes(order.studio) && me !== order.studio;
  const helper = !old && mine.data?.work.find((w) => w.studio === order.studio && canApprove(w));
  const due = canSendBack(order, pass ?? undefined, now);
  const missing = needsPeople(order, pass ?? undefined);
  const active = isActive(order, now);
  const who = person?.handle ? `@${person.handle}` : shortWallet(order.holder.address);
  const chain = order.payer.chain?.name ?? "Stellar";

  const title =
    order.status === "held"
      ? due
        ? "Time ran out, so the money can go back"
        : "Paid, waiting for a yes"
      : order.status === "approved"
        ? active
          ? "Approved, they can come in"
          : "Approved, and now finished"
        : order.reason === "cancelled"
          ? "Cancelled, money returned"
          : "Sent back in full";
  const note =
    order.status === "held"
      ? due
        ? "It costs nothing to send it back, and it can only go to whoever paid."
        : missing
          ? `${place} can say yes once ${count(missing, "more person joins", "more people join")}.`
          : `${place} has ${span(Math.max(0, order.answerBy - now))} left to answer.`
      : order.status === "approved"
        ? active
          ? remaining(order, now)
          : `It ended on ${dayAndTime(order.expiresAt)}.`
        : `${refundText(order.reason)}.`;

  const collect = async () => {
    if (refund?.state !== "ready" || !order.payer.chainKey) return;
    setProblem(null);
    try {
      setCollecting("Check your wallet…");
      const { address } = await connectEvmWallet();
      const hash = await sendEvmCall(address, order.payer.chainKey, refund.collect);
      setCollecting(`Confirming on ${chain}…`);
      await waitForEvmReceipt(hash);
      await refresh();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setCollecting(null);
    }
  };

  const steps = [
    { title: order.given ? "Given by the studio" : order.paid ? `${usdc(order.paid)} paid from ${chain}` : "Asked for a free place", time: order.openedAt, hash: hashes.pay },
    ...(order.status === "approved" && !order.given ? [{ title: `${place} said yes`, time: order.closedAt, hash: hashes.approve }] : []),
    ...(order.status === "refunded" ? [{ title: refundText(order.reason), time: order.closedAt, hash: hashes.refund }] : []),
    ...(order.lastVisit ? [{ title: `Came in, ${count(order.visited, "visit")} so far`, time: order.lastVisit, hash: hashes.visits.at(-1) }] : []),
  ];

  return (
    <main className="ws-public ws-narrow">
      <article className="ws-card ws-receipt" aria-live="polite">
        <div className="ws-big-art">
          <PassArt id={order.passId} />
        </div>
        <div className="ws-receipt-body">
          <div className="ws-order-top">
            <span className="ws-dim">Order {pretty}</span>
            <OrderTag order={order} />
          </div>
          <div>
            <h1 className="ws-h1">{title}</h1>
            <p className="ws-lead">{note}</p>
          </div>
          <div className="ws-acts">
            {forMe && order.status === "approved" && active && (
              <Link to={`/app/me/pass/${code}`} onNavigate={go} className="lg-btn lg-btn-gold">
                Show my entry code
              </Link>
            )}
            {order.status === "held" && !due && studioHere && (
              <button
                type="button"
                className="lg-btn lg-btn-gold"
                onClick={() => {
                  wallets.switchTestWallet(order.studio);
                  go(`/app/studio/orders/${code}`);
                }}
              >
                Answer it as the studio
              </button>
            )}
            {order.status === "held" && !due && !old && me === order.studio && (
              <Link to={`/app/studio/orders/${code}`} onNavigate={go} className="lg-btn lg-btn-gold">
                Answer it
              </Link>
            )}
            {order.status === "held" && !due && helper && (
              <Link to={`/app/at/${order.studio}/orders/${code}`} onNavigate={go} className="lg-btn lg-btn-gold">
                Answer it for {place}
              </Link>
            )}
            {due && (
              <button type="button" className="lg-btn lg-btn-gold" data-quiet disabled={collecting !== null} onClick={() => {
                setCollecting("Sending it back…");
                setProblem(null);
                void courierClient(order.contract)
                  .then((c) => c.refund(order.id))
                  .then(refresh, (error) => setProblem(problemText(error)))
                  .finally(() => setCollecting(null));
              }}>
                {collecting ?? "Send the money back"}
              </button>
            )}
            {refund?.state === "ready" && stuck && (
              <button type="button" className="lg-btn lg-btn-gold" data-quiet disabled={collecting !== null} onClick={() => void collect()}>
                {collecting ?? `Collect ${usdc(order.paid)} on ${chain}`}
              </button>
            )}
            <CopyButton text={`${window.location.origin}/r/${code}`}>Copy link</CopyButton>
          </div>
          {problem && (
            <p className="ws-problem" role="alert">
              {problem}
            </p>
          )}
          {order.status === "refunded" && order.payer.kind === "evm" && (
            <p className="ws-dim">
              {refund?.state === "delivered"
                ? `The money is back in ${shortWallet(order.payer.address)} on ${chain}.`
                : refund?.state === "ready" && stuck
                  ? `It has left Stellar, but we couldn’t deliver it on ${chain}. You can, with one transaction. It can only land in ${shortWallet(order.payer.address)}.`
                  : `It’s on its way back to ${shortWallet(order.payer.address)} on ${chain}. That usually takes under a minute, and there’s nothing for you to do or pay.`}
            </p>
          )}

          <dl className="ws-facts">
            <div>
              <dt>Pass</dt>
              <dd>
                {studio && order.terms ? (
                  <Link to={`/@${studio.handle}`} onNavigate={go}>
                    {order.terms.title}
                  </Link>
                ) : (
                  (order.terms?.title ?? "Couldn’t be read")
                )}
                <small>{place}</small>
              </dd>
            </div>
            {order.terms && (
              <div>
                <dt>What it gives</dt>
                <dd>{promise(order.terms)}</dd>
              </div>
            )}
            <div>
              <dt>Payment</dt>
              <dd>
                {order.given ? "None" : order.status === "held" ? `${usdc(order.paid)}, held by the contract` : order.status === "approved" ? `${usdc(order.paid)}, paid out` : `${usdc(order.paid)}, returned`}
                {order.sponsored > 0n && <small>{order.status === "refunded" ? `the sponsor’s ${usdc(order.sponsored)} went back to them` : `plus ${usdc(order.sponsored)} from a sponsor`}</small>}
                {!order.given && <small>from {shortWallet(order.payer.address)}</small>}
              </dd>
            </div>
            <div>
              <dt>Access</dt>
              <dd>
                {order.status === "approved" ? (active ? `Until ${dayAndTime(order.expiresAt)}` : "Ended") : order.status === "held" ? "None yet" : "None"}
                <small>for {who}</small>
              </dd>
            </div>
            {order.cuts.length > 0 && order.status !== "refunded" && (
              <div>
                <dt>To the team</dt>
                <dd>
                  {usdc(order.cuts.reduce((n, c) => n + c.amount, 0n))}
                  <small>{order.status === "approved" ? "paid with the approval" : "if the studio says yes"}</small>
                </dd>
              </div>
            )}
          </dl>

          <ol className="ws-time">
            {steps.map((s) => (
              <li key={s.title}>
                <span>
                  <strong>{s.title}</strong>
                  <small>{dayAndTime(s.time)}</small>
                </span>
                {s.hash && (
                  <a href={`${EXPLORER}${s.hash}`} target="_blank" rel="noreferrer">
                    See it on Stellar <ArrowSquareOutIcon size={13} aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ol>
          <SignatureCheck receiptId={`order_${code}`} onNavigate={go} />
          {paidByMe && !forMe && active && <p className="ws-dim">You paid for this one. The entry code is on {who}’s phone.</p>}
          <p className="ws-fresh">Read straight from Stellar, and checked again every 10 seconds. Stellar keeps links to each transaction for about a week.</p>
        </div>
      </article>
    </main>
  );
}
