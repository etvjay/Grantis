import type { BuyerBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { count, usdc } from "../desk/text";
import { ActButton, Empty, Freshness, Head, Problem } from "../ui/bits";
import { PassArt } from "../ui/PassArt";

export function Sponsoring({ book }: { book: BuyerBook }) {
  const desk = useDesk();
  const { act, go, to } = desk;
  return (
    <>
      <Head title="Sponsoring" note="Cover part of a pass for people who can’t pay all of it. They still need the studio’s yes, and you get back whatever isn’t used." />
      {book.sponsoring.length === 0 ? (
        <Empty title="You’re not sponsoring anyone yet">
          <p>Open a studio’s page, choose a pass and press Sponsor places. You decide how much to cover and for how many people.</p>
          <Link to={to("/app/me/find")} onNavigate={go} className="lg-btn lg-btn-gold">
            Find a studio
          </Link>
        </Empty>
      ) : (
        <div className="ws-grid">
          {book.sponsoring.map((pass) => {
            const pot = pass.sponsorship!;
            const key = `pot-${pass.id}`;
            return (
              <article key={pass.id} className="ws-pass">
                <div className="ws-pass-art">
                  <PassArt id={pass.id} />
                </div>
                <div className="ws-pass-body">
                  <h2>{pass.terms.title}</h2>
                  <p>
                    {book.studios[pass.studio]?.title}. You cover {usdc(pot.each)} of the {pass.terms.price} USDC.
                  </p>
                  <dl className="ws-facts">
                    <div>
                      <dt>Helped so far</dt>
                      <dd>{count(pot.helped, "person", "people")}</dd>
                    </div>
                    <div>
                      <dt>Waiting for an answer</dt>
                      <dd>{usdc(pot.reserved)}</dd>
                    </div>
                    <div>
                      <dt>Left</dt>
                      <dd>
                        {usdc(pot.left)}
                        <small>enough for {count(Number(pot.left / pot.each), "more person", "more people")}</small>
                      </dd>
                    </div>
                  </dl>
                  <div className="ws-pass-foot">
                    <ActButton id={key} kind="small" doing="Getting it back…" disabled={pot.left === 0n} onClick={() => void act(key, (c) => c.takeBackSponsorship(pass.id), { sound: "reset" })}>
                      Take back what’s left
                    </ActButton>
                  </div>
                  <Problem for={key} />
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Freshness live={desk.mine} />
    </>
  );
}
