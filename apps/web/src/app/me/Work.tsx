import { orderCode, type BuyerBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { canApprove, canOpenDoor, earnedBy } from "../desk/stats";
import { DAY, count, day, money, shortWallet, usdc } from "../desk/text";
import { ActButton, Card, Empty, Freshness, Head, Note, OrderTag, Problem, Stat } from "../ui/bits";

/** What an instructor or a helper sees: their jobs and their own pay, never the studio's books. */
export function Work({ book }: { book: BuyerBook }) {
  const desk = useDesk();
  const { wallet, now, go, act, me } = desk;
  const cuts = book.earnings.flatMap((o) => o.cuts.filter((c) => wallet.includes(c.to)).map((cut) => ({ o, cut })));
  const all = wallet.map((w) => earnedBy(book.earnings, w));
  const month = wallet.map((w) => earnedBy(book.earnings.filter((o) => o.closedAt > now - 30 * DAY), w));
  const paid = (list: typeof all) => list.reduce((n, e) => n + e.paid, 0n);

  return (
    <>
      <Head title="Work and pay" note="Studios you work with, what you can do there, and what you’ve been paid." />
      {book.work.length === 0 && cuts.length === 0 ? (
        <Empty title="You’re not on a team yet">
          <p>
            When a studio adds you, it shows up here. Send them your wallet address{me && <> (<code className="ws-code">{shortWallet(me)}</code>)</>} or your @name. If you teach, your cut of each sale lands in your wallet the moment the studio says yes.
          </p>
        </Empty>
      ) : (
        <>
          <div className="ws-stats">
            <Stat label="Paid, 30 days" value={money(paid(month))} unit="USDC" note={count(month.reduce((n, e) => n + e.sales, 0), "sale")} />
            <Stat label="Paid in all" value={money(paid(all))} unit="USDC" note="Already in your wallet" />
          </div>
          <div className="ws-cols">
            <Card title="What you were paid">
              {cuts.length ? (
                <div className="ws-scroll">
                  <table className="ws-table">
                    <thead>
                      <tr>
                        <th scope="col" className="ws-wide">Day</th>
                        <th scope="col">Sale</th>
                        <th scope="col">Now</th>
                        <th scope="col" className="ws-num">Your cut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cuts.slice(0, 60).map(({ o, cut }) => (
                        <tr key={`${o.id}-${cut.to}`}>
                          <td className="ws-dim ws-wide">{day(o.closedAt || o.openedAt)}</td>
                          <td>
                            <Link to={`/r/${orderCode(o.id)}`} onNavigate={go}>
                              {o.terms?.title}
                            </Link>
                            <div className="ws-dim">{book.studios[o.studio]?.title}</div>
                          </td>
                          <td>{cut.paid ? <span className="ws-dim">Paid</span> : <OrderTag order={o} />}</td>
                          <td className="ws-num">{cut.paid || o.status === "held" ? usdc(cut.amount) : "0 USDC"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="ws-dim">Nothing yet. Your cut shows up here with each sale.</p>
              )}
            </Card>
            <div className="ws-stack">
              {book.work.map((job) => {
                const key = `leave-${job.studio}`;
                return (
                  <section key={`${job.studio}-${job.address}`} className="ws-card ws-form">
                    <div>
                      <h2>{book.studios[job.studio]?.title ?? shortWallet(job.studio)}</h2>
                      <p className="ws-dim">{job.role || "On the team"}, as {job.name}, since {day(job.since)}</p>
                    </div>
                    <div className="ws-pass-foot">
                      {canApprove(job) && (
                        <Link to={`/app/at/${job.studio}/orders`} onNavigate={go} className="lg-btn lg-btn-sm lg-btn-gold">
                          Answer orders
                        </Link>
                      )}
                      {canOpenDoor(job) && (
                        <Link to={`/app/at/${job.studio}/door`} onNavigate={go} className="lg-btn lg-btn-sm">
                          Open the door
                        </Link>
                      )}
                      <ActButton id={key} kind="small" doing="Leaving…" disabled={me !== job.address} onClick={() => void act(key, (c) => c.removeMember(job.address, job.studio))}>
                        Leave
                      </ActButton>
                    </div>
                    {canApprove(job) && <p className="ws-dim">You can approve {job.approvalsPerDay} a day.</p>}
                    <Problem for={key} />
                  </section>
                );
              })}
              <Note>The studio sets your cut, and the contract pays it. It can’t be held back once they approve someone.</Note>
            </div>
          </div>
        </>
      )}
      <Freshness live={desk.mine} />
    </>
  );
}
