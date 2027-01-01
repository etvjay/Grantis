import { useEffect, useState } from "react";
import type { Studio, StudioPass } from "@grantis-stellar/sdk/studio";
import { cleanName } from "@grantis-stellar/sdk/escrow";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { closedBecause, passPath } from "../desk/text";
import { Empty, Field, Head, Tag } from "../ui/bits";
import { PassCard } from "../ui/PassCard";

/** Studios we run ourselves. Anyone can open one, so a list of all of them would need a moderator. */
const OURS = ["northstar"];

export function FindStudio() {
  const { read, go, now, sample } = useDesk();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ours, setOurs] = useState<{ studio: Studio; passes: StudioPass[] }[] | null>(null);

  useEffect(() => {
    let live = true;
    void Promise.all(
      OURS.map(async (handle) => {
        const studio = (await read.findStudio(handle))?.studio;
        return studio ? [{ studio, passes: await read.getPasses(studio.address) }] : [];
      }),
    )
      .then((found) => live && setOurs(found.flat()))
      .catch(() => live && setOurs([]));
    return () => {
      live = false;
    };
  }, [read]);

  const look = async () => {
    setProblem(null);
    let handle: string;
    try {
      handle = cleanName(text.replace(/^.*\/@/, "").replace(/\/.*$/, ""));
    } catch {
      return setProblem("A studio’s name has 2 to 32 letters, numbers or dashes, such as @northstar.");
    }
    setBusy(true);
    try {
      const found = await read.findStudio(handle);
      if (found?.studio) go(`/@${handle}`);
      else setProblem(found ? `@${handle} belongs to someone, but they haven’t opened a studio.` : `Nobody has @${handle} yet.`);
    } catch {
      setProblem("Couldn’t reach Stellar. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head title="Find a studio" note="Most studios will send you a link. If you only have a name, look it up here." />
      <form
        className="ws-card"
        onSubmit={(e) => {
          e.preventDefault();
          void look();
        }}
      >
        <Field label="Studio name or link" problem={problem}>
          {(p) => (
            <span className="ws-line">
              <input {...p} value={text} onChange={(e) => setText(e.target.value)} placeholder="@northstar" autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <button type="submit" className="lg-btn lg-btn-gold" disabled={busy || !text.trim()}>
                {busy ? "Looking…" : "Open"}
              </button>
            </span>
          )}
        </Field>
      </form>
      {ours?.map(({ studio, passes }) => (
        <section key={studio.address} className="ws-stack">
          <div className="ws-between">
            <div>
              <h2 className="ws-h2">{studio.title}</h2>
              <p className="ws-dim">Our example studio. The passes are real, on a test network, and cost test money.</p>
            </div>
            {!sample && (
              <Link to={`/@${studio.handle}`} onNavigate={go} className="lg-btn">
                Open the page
              </Link>
            )}
          </div>
          <div className="ws-grid">
            {passes
              .filter((p) => p.onSale)
              .map((p) => {
                const closed = closedBecause(p, now);
                return (
                  <PassCard key={p.id} id={p.id} terms={p.terms} heading="h3" tag={closed ? <Tag tone="done">{closed}</Tag> : undefined}>
                    {!sample && (
                      <div className="ws-pass-foot">
                        <Link to={passPath(studio.handle, p, passes)} onNavigate={go} className="lg-btn lg-btn-sm">
                          See this pass
                        </Link>
                      </div>
                    )}
                  </PassCard>
                );
              })}
          </div>
        </section>
      ))}
      {ours?.length === 0 && !sample && (
        <Empty title="Know someone who teaches?">
          <p>Anyone can open a studio in a minute. Switch to Studio at the top and pick a name.</p>
        </Empty>
      )}
    </>
  );
}
