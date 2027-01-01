import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import { orderCode, orderNumber, type BuyerBook, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { ago, canSendBack, condition, count, dayAndTime, isActive, needsPeople, promise, remaining, shortWallet, span, usdc, why } from "../desk/text";
import { courierClient } from "../desk/courier";
import { ActButton, Card, Empty, Freshness, Head, Note, OrderTag, Problem } from "../ui/bits";
import { PassArt } from "../ui/PassArt";
import { travels } from "../front/travels";
import { EntryPass } from "./EntryPass";

const studioName = (book: BuyerBook, order: StudioOrder) => book.studios[order.studio]?.title ?? shortWallet(order.studio);

function Ticket({ order, book }: { order: StudioOrder; book: BuyerBook }) {
  const { to, go, now } = useDesk();
  return (
    <Link to={to(`/app/me/pass/${orderCode(order.id)}`)} onNavigate={go} className="ws-ticket">
      <span className="ws-ticket-art">
        <PassArt id={order.passId} />
      </span>
      <span className="ws-ticket-body">
        <small>{studioName(book, order)}</small>
        <strong>{order.terms?.title}</strong>
        <span className="ws-ticket-foot">
          <span>{remaining(order, now)}</span>
          <em>
            Show code <CaretRightIcon size={13} weight="bold" aria-hidden="true" />
          </em>
        </span>
      </span>
    </Link>
  );
}

/** Orders this person holds, rather than ones they only paid for. */
export const held = (book: BuyerBook, mine: readonly string[]) => book.orders.filter((o) => mine.includes(o.holder.address));

export function MyPasses({ book }: { book: BuyerBook }) {
  const desk = useDesk();
  const { now, to, go, wallet, sample } = desk;
  const mine = held(book, wallet);
  const active = mine.filter((o) => isActive(o, now));
  const waiting = mine.filter((o) => o.status === "held");
  const before = mine.filter((o) => !active.includes(o) && !waiting.includes(o));
  const onTheWay = sample ? [] : travels();
  const row = (o: StudioOrder) => (
    <li key={o.id}>
      <span className="ws-thumb">
        <PassArt id={o.passId} />
      </span>
      <span className="ws-grow">
        <strong>
          <Link to={to(`/app/me/pass/${orderCode(o.id)}`)} onNavigate={go}>
            {o.terms?.title ?? "A payment"}
          </Link>
        </strong>
        <small>
          {studioName(book, o)}
          {o.status === "held" ? `, answers within ${span(Math.max(0, o.answerBy - now))}` : `, ${ago(o.closedAt, now)}`}
        </small>
      </span>
      <OrderTag order={o} />
    </li>
  );

  return (
    <>
      <Head
        title={active.length ? (active.length === 1 ? "You’re in" : `You’re in at ${count(new Set(active.map((o) => o.studio)).size, "studio")}`) : waiting.length ? "Waiting to hear" : "My passes"}
        note={
          active.length
            ? "Open a pass to show its code at the door."
            : waiting.length
              ? "Your money is held, not spent. If the studio says no or never answers, you get it back."
              : "Everything you’re let in to, from every wallet you’ve linked."
        }
      >
        <Link to={to("/app/me/find")} onNavigate={go} className="lg-btn">
          Find a studio
        </Link>
      </Head>
      {onTheWay.length > 0 && (
        <Card title="On its way">
          <ul className="ws-rows">
            {onTheWay.map((t) => (
              <li key={t.hash}>
                <span className="ws-grow">
                  <strong>{t.title}</strong>
                  <small>Your payment from another chain hasn’t arrived yet. It’s safe.</small>
                </span>
                <Link to={`/pay/${t.chain}/${t.hash}`} onNavigate={go} className="lg-btn lg-btn-sm">
                  Follow it
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {active.length > 0 && (
        <div className="ws-tickets">
          {active.map((o) => (
            <Ticket key={o.id} order={o} book={book} />
          ))}
        </div>
      )}
      {waiting.length > 0 && (
        <Card title="Waiting for an answer">
          <ul className="ws-rows">{waiting.map(row)}</ul>
        </Card>
      )}
      {before.length > 0 && (
        <Card title="Before">
          <ul className="ws-rows">{before.slice(0, 30).map(row)}</ul>
        </Card>
      )}
      {mine.length === 0 && (
        <Empty title="No passes yet">
          <p>
            A pass is a place somewhere: a month of classes, five visits, one evening. You pay, the studio says yes, and your code opens the door. If it says no, you get your money back.
          </p>
          <div className="ws-acts">
            <Link to={to("/app/me/find")} onNavigate={go} className="lg-btn lg-btn-gold">
              Find a studio
            </Link>
            {!sample && (
              <Link to="/app/sample/me" onNavigate={go} className="lg-btn">
                See what it looks like
              </Link>
            )}
          </div>
        </Empty>
      )}
      <Freshness live={desk.mine} />
    </>
  );
}

export function MyPass({ book, code }: { book: BuyerBook; code: string }) {
  const desk = useDesk();
  const { now, to, go, wallet, sample, act } = desk;
  const id = orderNumber(code);
  const order = book.orders.find((o) => o.id === id);
  if (!order) {
    return (
      <>
        <Head title="That pass isn’t here" />
        <Empty title="It may belong to another wallet">
          <p>Connect the wallet you paid with, or link it to your ID and it’ll show up with the rest.</p>
          <Link to={to("/app/me")} onNavigate={go} className="lg-btn lg-btn-gold">
            My passes
          </Link>
        </Empty>
      </>
    );
  }
  const studio = studioName(book, order);
  const terms = order.terms;
  const active = isActive(order, now);
  const pass = book.passes[order.passId];
  const missing = needsPeople(order, pass);
  const due = canSendBack(order, pass, now);
  const handle = book.studios[order.studio]?.handle;
  const forMe = wallet.includes(order.holder.address);
  return (
    <>
      <Head title={terms?.title ?? "A payment"} note={studio}>
        <OrderTag order={order} />
      </Head>
      <div className="ws-cols ws-passpage">
        <section className="ws-card ws-big">
          <div className="ws-big-art">
            <PassArt id={order.passId} />
          </div>
          {active && forMe ? (
            <EntryPass order={order} />
          ) : (
            <div className="ws-entry ws-entry-off">
              <h3>
                {order.status === "held"
                  ? due
                    ? "You can have your money back"
                    : "Your money is waiting here"
                  : active
                    ? "This one is someone else’s"
                    : order.status === "approved"
                      ? "This pass has ended"
                      : "Your money went back"}
              </h3>
              <p>
                {order.status === "held"
                  ? due
                    ? "The studio ran out of time. Getting it back takes one tap and costs you nothing."
                    : missing
                      ? `${count(missing, "more person has", "more people have")} to join before ${dayAndTime(terms?.joinBy ?? 0)}. If they don’t, you get your money back.`
                      : `${studio} has ${span(Math.max(0, order.answerBy - now))} left to answer. Your code shows up here once they say yes.`
                  : active
                    ? "You paid for it, and the code is on their phone."
                    : why(order, studio, wallet)}
              </p>
              {due && (
                <ActButton id="back" kind="gold" doing="Getting it back…" onClick={() => void act("back", async (c) => (sample ? c : await courierClient()).refund(order.id), { sound: "approve" })}>
                  Get {usdc(order.paid)} back
                </ActButton>
              )}
              <Problem for="back" />
            </div>
          )}
        </section>

        <div className="ws-stack">
          <Card title="Why you have this">
            <p className="ws-why">{why(order, studio, wallet)}</p>
            <dl className="ws-facts">
              {active && (
                <div>
                  <dt>What’s left</dt>
                  <dd>{remaining(order, now)}</dd>
                </div>
              )}
              {order.status === "approved" && (
                <div>
                  <dt>Good until</dt>
                  <dd>{dayAndTime(order.expiresAt)}</dd>
                </div>
              )}
              {order.status === "approved" && (
                <div>
                  <dt>You’ve come</dt>
                  <dd>
                    {count(order.visited, "time")}
                    {order.lastVisit > 0 && <small>last {ago(order.lastVisit, now)}</small>}
                  </dd>
                </div>
              )}
              {!order.given && (
                <div>
                  <dt>Paid from</dt>
                  <dd>
                    {order.payer.chain?.name ?? "Stellar"}
                    <small>{shortWallet(order.payer.address)}</small>
                  </dd>
                </div>
              )}
              <div>
                <dt>Held by</dt>
                <dd>
                  {forMe ? "You" : "Someone else"}
                  <small>{shortWallet(order.holder.address)}</small>
                </dd>
              </div>
            </dl>
          </Card>
          {terms && (
            <Card title="What you get">
              <p className="ws-why">{promise(terms)}</p>
              <ul className="ws-gets">
                {terms.includes.map((line) => (
                  <li key={line}>
                    <CheckIcon size={15} weight="bold" aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
              {order.status === "held" && condition(terms) && <p className="ws-dim">{condition(terms)}</p>}
            </Card>
          )}
          {!sample && (
            <div className="ws-acts">
              <Link to={`/r/${orderCode(order.id)}`} onNavigate={go} className="lg-btn">
                Receipt
              </Link>
              {handle && (
                <Link to={`/@${handle}`} onNavigate={go} className="lg-btn">
                  {studio}
                </Link>
              )}
            </div>
          )}
          <Note>The studio can’t change what you bought. These are the terms from the moment you paid, kept on Stellar.</Note>
        </div>
      </div>
      <Freshness live={desk.mine} />
    </>
  );
}
