import { useMemo, useState } from "react";
import { orderCode, type StudioBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { daily, members, moneySince, total, waiting } from "../desk/stats";
import { DAY, ago, count, day, dayAndTime, fullDay, money, needsPeople, placesLeft, refundText, span, usdc } from "../desk/text";
import { Card, CopyButton, Empty, Freshness, Head, Stat, Steps, Tag, Who } from "../ui/bits";
import { addExamples } from "./examples";
import { ActButton, Problem } from "../ui/bits";

/** Money from approved orders, a bar for each day. */
function IncomeChart({ book }: { book: StudioBook }) {
  const { now } = useDesk();
  const days = useMemo(() => daily(book.orders, 30, now), [book.orders, now]);
  const [at, setAt] = useState<number | null>(null);
  const most = days.reduce((m, d) => (d.amount > m ? d.amount : m), 0n);
  const all = days.reduce((m, d) => m + d.amount, 0n);
  const share = (amount: bigint) => (most ? Number((amount * 1_000n) / most) / 10 : 0);
  const shown = at === null ? null : days[at];
  return (
    <Card title="Money in, last 30 days" aside={<strong className="ws-num">{usdc(all)}</strong>}>
      <div className="ws-chart" onPointerLeave={() => setAt(null)}>
        {days.map((d, i) => (
          <button
            key={d.start}
            type="button"
            data-quiet
            data-none={d.amount ? undefined : ""}
            aria-label={`${day(d.start)}: ${usdc(d.amount)} from ${count(d.sales, "sale")}`}
            onPointerEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
          >
            <i style={d.amount ? { height: `${share(d.amount)}%` } : undefined} />
          </button>
        ))}
        {shown && at !== null && (
          <div
            className="ws-tip"
            style={{
              left: `${Math.min(88, Math.max(12, ((at + 0.5) / days.length) * 100))}%`,
              bottom: `calc(${share(shown.amount)}% + 8px)`,
            }}
          >
            <strong>{usdc(shown.amount)}</strong>
            {fullDay(shown.start)}, {count(shown.sales, "sale")}
          </div>
        )}
      </div>
      <div className="ws-axis" aria-hidden="true">
        <span>{day(days[0].start)}</span>
        <span>{day(days[15].start)}</span>
        <span>Today</span>
      </div>
    </Card>
  );
}

function Recent({ book }: { book: StudioBook }) {
  const { now, go, to } = useDesk();
  const moments = book.orders
    .flatMap((o) => {
      const who = o.holder.address;
      const pass = o.terms?.title ?? "a pass";
      return [
        { time: o.openedAt, who, o, text: o.given ? `was given ${pass}` : `asked for ${pass}` },
        ...(o.status === "approved" && !o.given ? [{ time: o.closedAt, who, o, text: `got in to ${pass}, ${usdc(total(o))}` }] : []),
        ...(o.status === "refunded" ? [{ time: o.closedAt, who, o, text: `got ${usdc(o.paid)} back. ${refundText(o.reason)}` }] : []),
        ...(o.lastVisit ? [{ time: o.lastVisit, who, o, text: `came in on ${pass}` }] : []),
      ];
    })
    .sort((a, b) => b.time - a.time)
    .slice(0, 7);
  return (
    <Card title="Lately">
      <ul className="ws-rows">
        {moments.map((m, i) => (
          <li key={`${m.o.id}-${i}`}>
            <Who name={book.names[m.who]} wallet={m.who} />
            <span className="ws-grow ws-dim">
              <Link to={to(`/app/studio/orders/${orderCode(m.o.id)}`)} onNavigate={go}>
                {m.text}
              </Link>
            </span>
            <span className="ws-dim">{ago(m.time, now)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function StudioHome({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { now, go, to, act } = desk;
  const studio = book.studio!;
  const held = waiting(book.orders);
  const month = moneySince(book.orders, now - 30 * DAY);
  const people = members(book, now).filter((m) => m.active.length);
  const visitsToday = book.orders.filter((o) => now - o.lastVisit < DAY && o.lastVisit).length;
  const link = `${window.location.origin}/@${studio.handle}`;
  const soon = held.filter((o) => needsPeople(o, book.passes.find((p) => p.id === o.passId)) === 0);
  const dated = book.passes.filter((p) => p.onSale && p.terms.startsAt > now).sort((a, b) => a.terms.startsAt - b.terms.startsAt);
  const started = book.passes.length > 0 && book.orders.length > 0;

  return (
    <>
      <Head
        title={held.length ? `${count(held.length, "person is", "people are")} waiting for you` : started ? "Nobody is waiting" : `${studio.title} is open`}
        note={
          soon.length
            ? `The first one runs out in ${span(Math.max(0, soon[0].answerBy - now))}. If you don’t answer, they can take their money back.`
            : started
              ? "When someone asks for a place, it shows up here."
              : "Three things left to do before your first sale."
        }
      >
        <CopyButton text={link} gold={!held.length}>
          Copy your link
        </CopyButton>
        {held.length > 0 && (
          <Link to={to("/app/studio/orders")} onNavigate={go} className="lg-btn lg-btn-sm lg-btn-gold">
            Answer them
          </Link>
        )}
      </Head>

      {started ? (
        <>
          <div className="ws-stats">
            <Stat label="Money in, 30 days" value={money(month.cameIn)} unit="USDC" note={count(month.sales, "sale")} to={to("/app/studio/money")} />
            <Stat label="Paid to your team" value={money(month.team)} unit="USDC" note={`${usdc(month.kept)} stayed with you`} to={to("/app/studio/team")} />
            <Stat label="People with a pass" value={String(people.length)} note={visitsToday ? `${count(visitsToday, "came", "came")} in today` : "Nobody in yet today"} to={to("/app/studio/people")} />
            <Stat label="Waiting" value={money(held.reduce((n, o) => n + total(o), 0n))} unit="USDC" note={`Held for ${count(held.length, "order")}`} to={to("/app/studio/orders")} />
          </div>
          <div className="ws-cols">
            <div className="ws-stack">
              <IncomeChart book={book} />
              <Recent book={book} />
            </div>
            <div className="ws-stack">
              <Card title="Coming up" aside={<Link to={to("/app/studio/door")} onNavigate={go}>Open the door</Link>}>
                {dated.length ? (
                  <ul className="ws-rows">
                    {dated.slice(0, 4).map((p) => {
                      const missing = Math.max(0, p.terms.minPeople - p.mostTaken);
                      return (
                        <li key={p.id}>
                          <span className="ws-grow">
                            <strong>{p.terms.title}</strong>
                            <small>{dayAndTime(p.terms.startsAt)}</small>
                          </span>
                          <Tag tone={missing ? "wait" : "good"}>{missing ? `${missing} more needed` : `${p.taken} in`}</Tag>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="ws-dim">No classes with a date. Passes without one start when you say yes.</p>
                )}
              </Card>
              <Card title="Places" aside={<Link to={to("/app/studio/passes")} onNavigate={go}>All passes</Link>}>
                <ul className="ws-rows">
                  {book.passes.filter((p) => p.onSale).slice(0, 5).map((p) => {
                    const left = placesLeft(p);
                    return (
                      <li key={p.id}>
                        <span className="ws-grow">
                          <strong>{p.terms.title}</strong>
                          <small>{left === null ? `${p.taken} so far, no limit` : left ? `${p.taken} of ${p.terms.places} taken` : "Full"}</small>
                          {left !== null && (
                            <span className="ws-meter" style={{ display: "block", marginTop: 8 }} aria-hidden="true">
                              <i style={{ width: `${(p.taken / p.terms.places) * 100}%` }} />
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </div>
          </div>
        </>
      ) : (
        <div className="ws-cols">
          <Card title="Get ready to sell">
            <Steps
              steps={[
                { done: true, title: "Open your studio", body: `You’re @${studio.handle}.` },
                {
                  done: book.passes.length > 0,
                  title: "Create your first pass",
                  body: "What it is, what people get, and the price.",
                  action: (
                    <Link to={to("/app/studio/passes/new")} onNavigate={go} className="lg-btn lg-btn-sm lg-btn-gold">
                      Create a pass
                    </Link>
                  ),
                },
                {
                  done: book.team.length > 0,
                  title: "Add your team",
                  body: "Optional. Instructors can get a cut of each sale.",
                  action: (
                    <Link to={to("/app/studio/team")} onNavigate={go} className="lg-btn lg-btn-sm">
                      Add someone
                    </Link>
                  ),
                },
                { done: false, title: "Share your link", body: link.replace(/^https?:\/\//, ""), action: <CopyButton text={link}>Copy it</CopyButton> },
              ]}
            />
          </Card>
          {book.passes.length === 0 || desk.busy === "examples" ? (
            <Empty title="Just looking around?">
              <p>Start with three example passes: a monthly cohort, a five-class pack and an evening that needs enough people. Change or remove them whenever you like.</p>
              <ActButton id="examples" kind="plain" doing="Creating them…" onClick={() => void act("examples", (c) => addExamples(c), { sound: "approve" })}>
                Add example passes
              </ActButton>
              <Problem for="examples" />
            </Empty>
          ) : (
            <TryIt />
          )}
        </div>
      )}
      <Freshness live={desk.book} />
    </>
  );
}

/** Someone alone with a test wallet can play both parts. */
function TryIt() {
  const { wallets, book, go } = useDesk();
  if (wallets.stellar?.kind !== "test") {
    return (
      <Empty title="Want to see it work first?">
        <p>Open your link in another browser, or send it to a friend. Any Stellar test wallet can ask for a place.</p>
      </Empty>
    );
  }
  return (
    <Empty title="Try the other side">
      <p>You’re using a test wallet, so you can play the buyer too. We’ll switch you to a second one and open your page.</p>
      <button
        type="button"
        className="lg-btn lg-btn-gold"
        onClick={() => {
          wallets.switchTestWallet();
          go(`/@${book.data?.studio?.handle}`);
        }}
      >
        Buy from myself
      </button>
    </Empty>
  );
}
