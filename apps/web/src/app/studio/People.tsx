import { useState } from "react";
import { orderCode, type StudioBook, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { bringRefundHome } from "../desk/gasless";
import { members, total } from "../desk/stats";
import { ago, count, day, remaining, usdc } from "../desk/text";
import { ActButton, Empty, Freshness, Head, OrderTag, Problem, Sheet, Who } from "../ui/bits";

/** End a pass early. The studio pays everything back, so it says exactly how much. */
function CancelSheet({ order, name, onClose }: { order: StudioOrder; name: string; onClose: () => void }) {
  const { act, owner, sample } = useDesk();
  const amount = total(order);
  const toTeam = order.cuts.filter((c) => c.paid).reduce((n, c) => n + c.amount, 0n);
  return (
    <Sheet title="End this pass?" onClose={onClose}>
      <p>
        {name} won’t be able to come in on <strong>{order.terms?.title}</strong> any more.
      </p>
      {amount > 0n ? (
        <p className="ws-dim">
          You pay the full {usdc(amount)} back from your own wallet.
          {toTeam > 0n && ` Your team keeps the ${usdc(toTeam)} they were already paid.`}
        </p>
      ) : (
        <p className="ws-dim">Nothing was paid for it, so no money moves.</p>
      )}
      <div className="ws-acts">
        <ActButton id="cancel" kind="gold" doing="Ending it…" disabled={!owner} onClick={() => void act("cancel", (c) => c.cancel(order.id), { sound: "decline" }).then((ok) => {
          if (!ok) return;
          if (!sample && order.payer.kind === "evm") void bringRefundHome(order.id);
          onClose();
        })}>
          {amount > 0n ? `End it and pay back ${usdc(amount)}` : "End the pass"}
        </ActButton>
        <button type="button" className="lg-btn" onClick={onClose}>
          Keep it
        </button>
      </div>
      <Problem for="cancel" />
    </Sheet>
  );
}

export function StudioPeople({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { now, go, to } = desk;
  const [pass, setPass] = useState(0);
  const [text, setText] = useState("");
  const [ending, setEnding] = useState<{ order: StudioOrder; name: string } | null>(null);
  const everyone = members(book, now);
  const query = text.trim().toLowerCase().replace(/^@/, "");
  const shown = everyone.filter(
    (m) => (!pass || m.orders.some((o) => o.passId === pass)) && (!query || m.name?.includes(query) || m.wallet.toLowerCase().includes(query)),
  );
  const inside = everyone.filter((m) => m.active.length).length;

  return (
    <>
      <Head title="People" note={everyone.length ? `${count(inside, "person", "people")} can come in right now. ${count(everyone.length, "person has", "people have")} held a pass.` : "Everyone you’ve said yes to, and what they can come in on."} />
      {everyone.length === 0 ? (
        <Empty title="Nobody yet">
          <p>When you approve an order or give a pass away, that person shows up here with what they hold and how often they come.</p>
          <Link to={to("/app/studio/passes")} onNavigate={go} className="lg-btn">
            Give someone a pass
          </Link>
        </Empty>
      ) : (
        <section className="ws-card">
          <div className="ws-filter">
            <input className="ws-input" type="search" aria-label="Find someone" placeholder="Find a name or wallet" value={text} onChange={(e) => setText(e.target.value)} />
            <span className="ws-field">
              <select aria-label="Which pass" value={pass} onChange={(e) => setPass(Number(e.target.value))}>
                <option value={0}>Every pass</option>
                {book.passes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.terms.title}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <div className="ws-scroll">
            <table className="ws-table">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Pass</th>
                  <th scope="col">What’s left</th>
                  <th scope="col" className="ws-wide">How they got it</th>
                  <th scope="col" className="ws-wide">Last came in</th>
                  <th scope="col">
                    <span className="lg-sr">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 100).map((m) => {
                  const order = m.active.find((o) => !pass || o.passId === pass) ?? m.orders.find((o) => !pass || o.passId === pass) ?? m.orders[0];
                  const on = m.active.includes(order);
                  return (
                    <tr key={m.wallet}>
                      <td>
                        <Who name={m.name} wallet={m.wallet} />
                      </td>
                      <td>
                        <Link to={to(`/app/studio/orders/${orderCode(order.id)}`)} onNavigate={go}>
                          {order.terms?.title}
                        </Link>
                        {m.orders.length > 1 && <div className="ws-dim">{count(m.orders.length, "pass", "passes")} in all</div>}
                      </td>
                      <td>{on ? remaining(order, now) : <OrderTag order={order} />}</td>
                      <td className="ws-dim ws-wide">
                        {order.given ? "You gave it" : total(order) ? `Paid ${usdc(order.paid)}` : "Free"}, {day(order.closedAt)}
                      </td>
                      <td className="ws-dim ws-wide">{m.lastVisit ? ago(m.lastVisit, now) : "Not yet"}</td>
                      <td className="ws-num">
                        {on && (
                          <button type="button" className="lg-btn lg-btn-sm" onClick={() => setEnding({ order, name: m.name ? `@${m.name}` : "This person" })}>
                            End
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!shown.length && <p className="ws-dim">Nobody matches that.</p>}
        </section>
      )}
      {ending && <CancelSheet {...ending} onClose={() => setEnding(null)} />}
      <Freshness live={desk.book} />
    </>
  );
}
