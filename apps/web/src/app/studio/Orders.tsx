import { useEffect, useRef, useState } from "react";
import { orderCode, orderNumber, type StudioBook, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { bringRefundHome } from "../desk/gasless";
import { total, waiting } from "../desk/stats";
import { ago, canSendBack, count, dayAndTime, money, needsPeople, placesLeft, refundText, shortWallet, span, usdc } from "../desk/text";
import { courierClient } from "../desk/courier";
import { ActButton, Empty, Freshness, Head, OrderTag, Problem, Who } from "../ui/bits";

type Filter = "waiting" | "approved" | "refunded" | "all";

function OrderCard({ order, book, onAnswer }: { order: StudioOrder; book: StudioBook; onAnswer: () => void }) {
  const { now, act: send, owner, me, sample } = useDesk();
  // Stay on this order, to see how it ends.
  const act: typeof send = (...args) => {
    onAnswer();
    return send(...args);
  };
  const pass = book.passes.find((p) => p.id === order.passId);
  const nameOf = (wallet: string) => book.team.find((m) => m.address === wallet)?.name ?? shortWallet(wallet);
  const missing = needsPeople(order, pass);
  const late = canSendBack(order, pass, now);
  const all = total(order);
  const team = order.cuts.reduce((n, c) => n + (order.status === "approved" && !c.paid ? 0n : c.amount), 0n);
  const chain = order.payer.chain?.name.replace(" Sepolia", "").replace(" Fuji", "") ?? "Stellar";
  const key = `order-${order.id}`;
  /** The buyer shouldn't need gas on their chain to get their own money back. */
  const home = (ok: unknown) => {
    if (ok && !sample && order.payer.kind === "evm") void bringRefundHome(order.id);
  };
  const left = pass ? placesLeft(pass) : null;
  const before = book.orders.filter((o) => o.holder.address === order.holder.address && o.id !== order.id && o.status === "approved").length;
  const approver = order.closedBy && (order.closedBy === order.studio ? (owner && me === order.studio ? "you" : "the studio") : nameOf(order.closedBy));

  return (
    <article className="ws-card ws-order" aria-live="polite">
      <div className="ws-order-top">
        <div>
          <h2>{order.terms?.title ?? "A pass"}</h2>
          <span className="ws-dim">Order {orderCode(order.id).replace(/(.{4})/, "$1-")}</span>
        </div>
        <OrderTag order={order} />
      </div>
      <Who name={book.names[order.holder.address]} wallet={order.holder.address} />

      <dl className="ws-facts">
        <div>
          <dt>{order.given ? "Given" : "Paid"}</dt>
          <dd>
            {order.given ? "No payment" : order.paid ? usdc(order.paid) : "Nothing, it’s free"}
            {!order.given && order.paid > 0n && <small>from {chain}</small>}
            {order.sponsored > 0n && <small>and a sponsor covers {usdc(order.sponsored)}</small>}
          </dd>
        </div>
        {order.payer.address !== order.holder.address && !order.given && (
          <div>
            <dt>Paid by</dt>
            <dd>
              {book.names[order.payer.address] ? `@${book.names[order.payer.address]}` : shortWallet(order.payer.address)}
              <small>Any refund goes to them</small>
            </dd>
          </div>
        )}
        <div>
          <dt>Asked</dt>
          <dd>{ago(order.openedAt, now)}</dd>
        </div>
        {order.status === "held" && (
          <>
            <div>
              <dt>{late ? "Time ran out" : "Answer within"}</dt>
              <dd>{late ? ago(Math.min(order.answerBy, now), now) : span(order.answerBy - now)}</dd>
            </div>
            <div>
              <dt>Been here before?</dt>
              <dd>{before ? count(before, "earlier pass", "earlier passes") : "First time"}</dd>
            </div>
            {left !== null && pass && (
              <div>
                <dt>Places</dt>
                <dd>{`${pass.taken} of ${pass.terms.places} taken, this one included`}</dd>
              </div>
            )}
          </>
        )}
        {order.status === "approved" && (
          <>
            <div>
              <dt>Approved</dt>
              <dd>
                {dayAndTime(order.closedAt)}
                {approver && <small>by {approver}</small>}
              </dd>
            </div>
            <div>
              <dt>Good until</dt>
              <dd>{dayAndTime(order.expiresAt)}</dd>
            </div>
            <div>
              <dt>Visits</dt>
              <dd>
                {order.terms?.visits ? `${order.visited} of ${order.terms.visits}` : order.visited}
                {order.lastVisit > 0 && <small>last one {ago(order.lastVisit, now)}</small>}
              </dd>
            </div>
          </>
        )}
        {order.status === "refunded" && (
          <div>
            <dt>Sent back</dt>
            <dd>
              {dayAndTime(order.closedAt)}
              <small>{refundText(order.reason)}</small>
            </dd>
          </div>
        )}
      </dl>

      {order.status !== "refunded" && all > 0n && (
        <div className="ws-split">
          <h3>{order.status === "held" ? "If you say yes, in one transaction" : "Who got paid"}</h3>
          <p>
            <span>{owner ? "You" : "The studio"}</span>
            <strong className="ws-num">{usdc(all - team)}</strong>
          </p>
          {order.cuts.map((c) => (
            <p key={c.to}>
              <span>
                {nameOf(c.to)}
                {order.status === "approved" && !c.paid && <small className="ws-dim"> couldn’t take USDC, so it went to the studio</small>}
              </span>
              <strong className="ws-num">{order.status === "approved" && !c.paid ? "0 USDC" : usdc(c.amount)}</strong>
            </p>
          ))}
        </div>
      )}

      {order.status === "held" &&
        (late ? (
          <>
            <p className="ws-dim">
              {missing ? "Not enough people joined in time, so this can only go back." : "You ran out of time to approve this one, so it can only go back."} It costs nobody anything.
            </p>
            <ActButton id={key} kind="gold" doing="Sending it back…" onClick={() => void act(key, async (c) => (sample ? c : await courierClient()).refund(order.id), { sound: "decline" }).then(home)}>
              Send {money(order.paid)} USDC back
            </ActButton>
          </>
        ) : (
          <>
            {missing > 0 && (
              <p className="ws-dim">
                You can say yes once {count(missing, "more person joins", "more people join")}. If they don’t by {dayAndTime(order.terms?.joinBy ?? 0)}, everyone can take their money back.
              </p>
            )}
            <div className="ws-decide">
              <ActButton id={key} kind="gold" doing="Approving…" disabled={missing > 0} onClick={() => void act(key, (c) => c.approve(order.id), { sound: "approve" })}>
                Approve
              </ActButton>
              <ActButton id={`${key}-no`} doing="Sending it back…" onClick={() => void act(`${key}-no`, (c) => c.decline(order.id), { sound: "decline" }).then(home)}>
                Decline
              </ActButton>
            </div>
          </>
        ))}
      <Problem for={key} />
      <Problem for={`${key}-no`} />
      {!sample && (
        <Link to={`/r/${orderCode(order.id)}`} className="lg-link" target="_blank">
          Open the receipt
        </Link>
      )}
    </article>
  );
}

export function StudioOrders({ book, picked }: { book: StudioBook; picked: string | null }) {
  const desk = useDesk();
  const { now, go, owner } = desk;
  const held = waiting(book.orders);
  const lists: Record<Filter, StudioOrder[]> = {
    waiting: held,
    approved: book.orders.filter((o) => o.status === "approved"),
    refunded: book.orders.filter((o) => o.status === "refunded"),
    all: book.orders,
  };
  const wanted = picked ? orderNumber(picked) : null;
  const chosen = book.orders.find((o) => o.id === wanted);
  const [filter, setFilter] = useState<Filter>(chosen ? (chosen.status === "held" ? "waiting" : chosen.status) : held.length ? "waiting" : "all");
  const [open, setOpen] = useState<number | null>(chosen?.id ?? null);
  const shown = lists[filter].slice(0, 60);
  const order = book.orders.find((o) => o.id === open) ?? shown[0];
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen) setOpen(chosen.id);
    // Only when the link names another order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const pick = (id: number) => {
    setOpen(id);
    if (window.matchMedia("(max-width: 1020px)").matches) {
      window.setTimeout(() => card.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
    }
  };

  if (!book.orders.length) {
    return (
      <>
        <Head title="Orders" />
        <Empty title="No orders yet">
          <p>Share your link. When someone asks for a place, their payment waits here until you say yes or no.</p>
          <Link to={`/@${book.studio?.handle}`} onNavigate={go} className="lg-btn lg-btn-gold">
            See your page
          </Link>
        </Empty>
        <Freshness live={desk.book} />
      </>
    );
  }
  return (
    <>
      <Head title="Orders" note={held.length ? `${count(held.length, "person is", "people are")} waiting for an answer.` : "Nobody is waiting for an answer."} />
      <div className="ws-chips" role="group" aria-label="Which orders to show">
        {(["waiting", "approved", "refunded", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={f === filter}
            onClick={() => {
              setFilter(f);
              setOpen(null);
            }}
          >
            {{ waiting: "Waiting", approved: "Approved", refunded: "Sent back", all: "All" }[f]}
            <small>{lists[f].length}</small>
          </button>
        ))}
      </div>
      <div className="ws-cols ws-orders">
        <section className="ws-card">
          {shown.length ? (
            <ul className="ws-rows ws-pick">
              {shown.map((o) => (
                <li key={o.id}>
                  <button type="button" aria-pressed={o.id === order?.id} onClick={() => pick(o.id)}>
                    <Who name={book.names[o.holder.address]} wallet={o.holder.address} />
                    <span className="ws-grow">
                      <strong>{o.terms?.title}</strong>
                      <small>{o.status === "held" ? (now > o.answerBy ? "Time ran out" : `${span(o.answerBy - now)} left`) : ago(o.closedAt, now)}</small>
                    </span>
                    <span className="ws-num">{o.given ? "Given" : total(o) ? usdc(total(o)) : "Free"}</span>
                    {filter !== "waiting" && <OrderTag order={o} />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ws-dim">None right now.</p>
          )}
          {lists[filter].length > shown.length && <p className="ws-dim">The newest {shown.length} of {lists[filter].length}. Download the rest from Money.</p>}
        </section>
        <div ref={card} className="ws-stick">
          {order && <OrderCard key={order.id} order={order} book={book} onAnswer={() => setOpen(order.id)} />}
        </div>
      </div>
      {!owner && <p className="ws-dim">You’re answering for {book.studio?.title}. The money never goes through your wallet.</p>}
      <Freshness live={desk.book} />
    </>
  );
}
