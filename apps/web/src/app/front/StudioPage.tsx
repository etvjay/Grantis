import type { ReactNode } from "react";
import { HandCoinsIcon } from "@phosphor-icons/react";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { closedBecause, passPath, placesLeft, shortWallet } from "../desk/text";
import { CopyButton, Tag } from "../ui/bits";
import { PassArt } from "../ui/PassArt";
import { PassCard } from "../ui/PassCard";
import { useFront, type Front } from "./useFront";

export function Quiet({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="ws-public">
      <div className="ws-empty">
        <h1 className="ws-h1">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** What to show when there's no studio to show. */
export function NoFront({ front, handle }: { front: Front & { refresh: () => void }; handle: string }) {
  const { go, me } = useDesk();
  if (front.phase === "loading") {
    return (
      <main className="ws-public">
        <div className="ws-loading" role="status">
          <span className="lg-sr">Looking up @{handle}</span>
          <i />
          <i />
        </div>
      </main>
    );
  }
  if (front.phase === "failed") {
    return (
      <Quiet title="Can’t check right now">
        <p>Stellar didn’t answer, so we don’t know what @{handle} is selling. Don’t pay anyone until this page loads.</p>
        <button type="button" className="lg-btn lg-btn-gold" onClick={front.refresh}>
          Try again
        </button>
      </Quiet>
    );
  }
  if (front.phase === "closed") {
    const mine = front.owner === me;
    return (
      <Quiet title={mine ? `@${handle} is yours, but it’s not open yet` : `@${handle} isn’t open yet`}>
        <p>
          {mine
            ? "Say what you do and add a pass, and this becomes your page."
            : `The name belongs to ${shortWallet(front.owner)}, who hasn’t opened a studio. There’s nothing to buy here.`}
        </p>
        <Link to={mine ? "/app/studio" : "/@northstar"} onNavigate={go} className="lg-btn lg-btn-gold">
          {mine ? "Open my studio" : "See an example studio"}
        </Link>
      </Quiet>
    );
  }
  return (
    <Quiet title={`Nobody has @${handle} yet`}>
      <p>Check the spelling with whoever sent you. If you teach or host, the name could be yours.</p>
      <div className="ws-acts">
        <Link to="/app/studio" onNavigate={go} className="lg-btn lg-btn-gold">
          Open a studio
        </Link>
        <Link to="/@northstar" onNavigate={go} className="lg-btn">
          See an example
        </Link>
      </div>
    </Quiet>
  );
}

export function StudioPage({ handle }: { handle: string }) {
  const { go, me, now } = useDesk();
  const front = useFront(handle);
  if (front.phase !== "open") return <NoFront front={front} handle={handle} />;
  const { studio, passes } = front;
  const mine = studio.address === me;
  const selling = passes.filter((p) => p.onSale);
  return (
    <main className="ws-public">
      <section className="ws-hero">
        <div className="ws-hero-art">
          <PassArt id={studio.since} />
        </div>
        <div>
          <span className="ws-dim">@{studio.handle}</span>
          <h1 className="ws-h1">{studio.title}</h1>
          {studio.about && <p>{studio.about}</p>}
          <div className="ws-acts">
            <CopyButton text={`${window.location.origin}/@${studio.handle}`}>Copy link</CopyButton>
            {mine && (
              <Link to="/app/studio" onNavigate={go} className="lg-btn lg-btn-sm">
                Manage your studio
              </Link>
            )}
          </div>
        </div>
      </section>
      <p className="ws-promise">
        {studio.title} says yes or no to each person. Your money is held until then. If it’s a no, or there’s no answer, you get all of it back.
      </p>
      {selling.length ? (
        <div className="ws-grid">
          {selling.map((p) => {
            const closed = closedBecause(p, now);
            const left = placesLeft(p);
            const help = p.sponsorship && p.sponsorship.left >= p.sponsorship.each;
            return (
              <PassCard
                key={p.id}
                id={p.id}
                terms={p.terms}
                tag={closed ? <Tag tone="done">{closed}</Tag> : left !== null && left <= 5 ? <Tag tone="wait">{left === 1 ? "1 place left" : `${left} places left`}</Tag> : undefined}
              >
                {help && !closed && (
                  <p className="ws-help">
                    <HandCoinsIcon size={17} aria-hidden="true" /> Sponsored places available
                  </p>
                )}
                <div className="ws-pass-foot">
                  <Link to={passPath(studio.handle, p, passes)} onNavigate={go} className={`lg-btn${closed ? "" : " lg-btn-gold"}`}>
                    {closed ? "See it anyway" : "Ask for a place"}
                  </Link>
                </div>
              </PassCard>
            );
          })}
        </div>
      ) : (
        <div className="ws-empty">
          <h2>Nothing on sale right now</h2>
          <p>{mine ? "Create a pass and it shows up here." : "Check back later, or ask the studio."}</p>
        </div>
      )}
      <p className="ws-dim">
        Payments go to {shortWallet(studio.address)}. Test network, test money.
      </p>
    </main>
  );
}
