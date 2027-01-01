import { orderCode, type BuyerBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { total, waiting } from "../desk/stats";
import { dayAndTime, money, count, refundText, shortWallet, usdc } from "../desk/text";
import { Empty, Freshness, Head, OrderTag, Stat } from "../ui/bits";

export function Payments({ book }: { book: BuyerBook }) {
  const desk = useDesk();
  const { wallet, go, to, sample } = desk;
  const paid = book.orders.filter((o) => wallet.includes(o.payer.address) && !o.given);
  const sum = (orders: typeof paid) => orders.reduce((n, o) => n + o.paid, 0n);
  const held = waiting(paid);
  return (
    <>
      <Head title="Payments" note="What you’ve paid, where it is now, and the receipt for each one." />
      {paid.length === 0 ? (
        <Empty title="No payments yet">
          <p>When you ask for a place, your payment shows up here with a receipt you can share.</p>
        </Empty>
      ) : (
        <>
          <div className="ws-stats">
            <Stat label="Held for you" value={money(sum(held))} unit="USDC" note={`${count(held.length, "order")} without an answer`} />
            <Stat label="Paid to studios" value={money(sum(paid.filter((o) => o.status === "approved")))} unit="USDC" note="After they said yes" />
            <Stat label="Sent back to you" value={money(sum(paid.filter((o) => o.status === "refunded")))} unit="USDC" note="In full" />
          </div>
          <section className="ws-card">
            <div className="ws-scroll">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th scope="col" className="ws-wide">When</th>
                    <th scope="col">What for</th>
                    <th scope="col" className="ws-wide">From</th>
                    <th scope="col">Now</th>
                    <th scope="col" className="ws-num">You paid</th>
                  </tr>
                </thead>
                <tbody>
                  {paid.map((o) => (
                    <tr key={o.id}>
                      <td className="ws-dim ws-wide">{dayAndTime(o.openedAt)}</td>
                      <td>
                        <Link to={sample ? to(`/app/me/pass/${orderCode(o.id)}`) : `/r/${orderCode(o.id)}`} onNavigate={go}>
                          {o.terms?.title ?? "A payment"}
                        </Link>
                        <div className="ws-dim">
                          {book.studios[o.studio]?.title ?? shortWallet(o.studio)}
                          {!wallet.includes(o.holder.address) && `, for ${shortWallet(o.holder.address)}`}
                        </div>
                      </td>
                      <td className="ws-dim ws-wide">
                        {o.payer.chain?.name ?? "Stellar"}
                        <div>{shortWallet(o.payer.address)}</div>
                      </td>
                      <td>
                        <OrderTag order={o} />
                        {o.status === "refunded" && <div className="ws-dim">{refundText(o.reason)}</div>}
                      </td>
                      <td className="ws-num">
                        {total(o) ? usdc(o.paid) : "Free"}
                        {o.sponsored > 0n && <div className="ws-dim">sponsor: {usdc(o.sponsored)}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <Freshness live={desk.mine} />
    </>
  );
}
