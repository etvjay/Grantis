import { useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { orderCode, type StudioBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { moneySince, statementCsv, toTeam, total, waiting } from "../desk/stats";
import { DAY, count, day, money, shortWallet, usdc } from "../desk/text";
import { Card, Empty, Freshness, Head, Note, OrderTag, Stat } from "../ui/bits";

const RANGES = [
  { id: 7, label: "7 days" },
  { id: 30, label: "30 days" },
  { id: 0, label: "All time" },
] as const;

export function StudioMoney({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { now, go, to } = desk;
  const [range, setRange] = useState<number>(30);
  const since = range ? now - range * DAY : 0;
  const sums = moneySince(book.orders, since);
  const held = waiting(book.orders);
  const rows = book.orders.filter((o) => o.status !== "held" && !o.given && o.closedAt >= since && total(o) > 0n);
  const byPass = book.passes
    .map((p) => ({ pass: p, sums: moneySince(book.orders.filter((o) => o.passId === p.id), since) }))
    .filter((x) => x.sums.cameIn > 0n)
    .sort((a, b) => Number(b.sums.cameIn - a.sums.cameIn));

  const download = () => {
    const url = URL.createObjectURL(new Blob([statementCsv(book, orderCode)], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `grantis-${book.studio?.handle}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  return (
    <>
      <Head title="Money" note="What came in, who it went to, and what’s still waiting on you.">
        <button type="button" className="lg-btn ap-with-icon" onClick={download} disabled={!book.orders.length}>
          <DownloadSimpleIcon size={16} aria-hidden="true" /> Download as a spreadsheet
        </button>
      </Head>
      <div className="ws-chips" role="group" aria-label="How far back">
        {RANGES.map((r) => (
          <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="ws-stats">
        <Stat label="Came in" value={money(sums.cameIn)} unit="USDC" note={count(sums.sales, "sale")} />
        <Stat label="You kept" value={money(sums.kept)} unit="USDC" note="In your wallet already" />
        <Stat label="Went to your team" value={money(sums.team)} unit="USDC" note="Paid with each approval" to={to("/app/studio/team")} />
        <Stat label="Sent back" value={money(sums.sentBack)} unit="USDC" note="To the people who paid" />
        <Stat label="Waiting on you" value={money(held.reduce((n, o) => n + total(o), 0n))} unit="USDC" note={count(held.length, "order")} to={to("/app/studio/orders")} />
      </div>
      {rows.length === 0 ? (
        <Empty title="Nothing in this period">
          <p>Money shows up here once you answer an order.</p>
        </Empty>
      ) : (
        <div className="ws-cols">
          <Card title="Every payment">
            <div className="ws-scroll">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th scope="col" className="ws-wide">Answered</th>
                    <th scope="col">Who and what</th>
                    <th scope="col" className="ws-num">Paid</th>
                    <th scope="col" className="ws-num">Team</th>
                    <th scope="col" className="ws-num">You</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 80).map((o) => {
                    const team = toTeam(o);
                    const back = o.status === "refunded";
                    return (
                      <tr key={o.id}>
                        <td className="ws-dim ws-wide">{day(o.closedAt)}</td>
                        <td>
                          <Link to={to(`/app/studio/orders/${orderCode(o.id)}`)} onNavigate={go}>
                            {book.names[o.holder.address] ? `@${book.names[o.holder.address]}` : shortWallet(o.holder.address)}
                          </Link>
                          <div className="ws-dim">{o.terms?.title}</div>
                        </td>
                        <td className="ws-num">{usdc(total(o))}</td>
                        {back ? (
                          <td colSpan={2} className="ws-num">
                            <OrderTag order={o} />
                          </td>
                        ) : (
                          <>
                            <td className="ws-num">{team ? usdc(team) : "–"}</td>
                            <td className="ws-num">{usdc(total(o) - team)}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length > 80 && <p className="ws-dim">The newest 80 of {rows.length}. The spreadsheet has them all.</p>}
          </Card>
          <div className="ws-stack">
            <Card title="By pass">
              <ul className="ws-rows">
                {byPass.map(({ pass, sums: s }) => (
                  <li key={pass.id}>
                    <span className="ws-grow">
                      <strong>{pass.terms.title}</strong>
                      <small>{count(s.sales, "sale")}</small>
                      <span className="ws-meter" style={{ display: "block", marginTop: 8 }} aria-hidden="true">
                        <i style={{ width: `${Number((s.cameIn * 100n) / byPass[0].sums.cameIn)}%` }} />
                      </span>
                    </span>
                    <span className="ws-num">{usdc(s.cameIn)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Note>There’s no balance to withdraw. Approving an order puts your part straight in your wallet.</Note>
          </div>
        </div>
      )}
      {book.olderOrders > 0 && <p className="ws-dim">{count(book.olderOrders, "older order isn’t", "older orders aren’t")} counted here.</p>}
      <Freshness live={desk.book} />
    </>
  );
}
