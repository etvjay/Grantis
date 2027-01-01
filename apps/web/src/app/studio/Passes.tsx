import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { priceFor, type StudioBook, type StudioPass } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { closedBecause, count, passPath, placesLeft, usdc } from "../desk/text";
import { ActButton, CopyButton, Empty, Field, Freshness, Head, Problem, Sheet, Tag } from "../ui/bits";
import { PassCard } from "../ui/PassCard";
import { addExamples } from "./examples";

/** Hand someone a pass without a payment. */
function GiveSheet({ pass, onClose }: { pass: StudioPass; onClose: () => void }) {
  const { act, read } = useDesk();
  const [who, setWho] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const give = async () => {
    setProblem(null);
    const text = who.trim();
    let wallet = text;
    if (!StrKey.isValidEd25519PublicKey(text)) {
      try {
        const found = await read.findStudio(text);
        if (!found) return setProblem("Nobody has that name. Check it, or paste their wallet address.");
        wallet = found.owner;
      } catch (error) {
        return setProblem(text.startsWith("G") || text.startsWith("0x") ? "That isn’t a Stellar wallet address. It starts with G and has 56 characters." : error instanceof Error ? error.message : "Couldn’t look that up.");
      }
    }
    if (await act("give", (c) => c.give(pass.id, wallet), { sound: "approve" })) onClose();
  };
  return (
    <Sheet title={`Give away ${pass.terms.title}`} onClose={onClose} onSubmit={() => void give()}>
      <p className="ws-dim">They get the pass straight away and pay nothing. It takes a place like any other.</p>
      <Field label="Who is it for?" hint="Their @name, or a Stellar wallet address." problem={problem}>
        {(p) => <input {...p} value={who} onChange={(e) => setWho(e.target.value)} placeholder="@maya" autoComplete="off" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <div className="ws-acts">
        <ActButton id="give" type="submit" kind="gold" doing="Giving it…" disabled={!who.trim()}>
          Give the pass
        </ActButton>
      </div>
      <Problem for="give" />
    </Sheet>
  );
}

function StudioPassCard({ pass, book, onGive }: { pass: StudioPass; book: StudioBook; onGive: () => void }) {
  const { now, go, to, act, sample } = useDesk();
  const closed = closedBecause(pass, now);
  const left = placesLeft(pass);
  const pot = pass.sponsorship;
  const helped = pot && pot.left > 0n ? Number(pot.left / (pot.each || 1n)) : 0;
  const key = `sale-${pass.id}`;
  return (
    <PassCard id={pass.id} terms={pass.terms} brief tag={<Tag tone={closed ? "done" : "good"}>{closed ?? "On sale"}</Tag>}>
      {pass.terms.shares.length > 0 && (
        <p>
          {pass.terms.shares.map((s) => `${book.team.find((m) => m.address === s.to)?.name ?? "Someone who left"} gets ${s.percent}%`).join(", ")}
        </p>
      )}
      <div>
        <p>{left === null ? `${count(pass.taken, "person", "people")} so far, no limit` : `${pass.taken} of ${pass.terms.places} places taken`}</p>
        {left !== null && (
          <div className="ws-meter" style={{ marginTop: 8 }} aria-hidden="true">
            <i style={{ width: `${Math.min(100, (pass.taken / pass.terms.places) * 100)}%` }} />
          </div>
        )}
      </div>
      {helped > 0 && pot && <p>A sponsor covers {usdc(priceFor(pass, true).sponsored)} for the next {count(helped, "person", "people")}.</p>}
      <div className="ws-pass-foot">
        {!sample && book.studio && <CopyButton text={`${window.location.origin}${passPath(book.studio.handle, pass, book.passes)}`}>Copy link</CopyButton>}
        <Link to={to(`/app/studio/passes/${pass.id}`)} onNavigate={go} className="lg-btn lg-btn-sm">
          Change
        </Link>
        <button type="button" className="lg-btn lg-btn-sm" onClick={onGive}>
          Give one
        </button>
        <ActButton id={key} kind="small" doing="Saving…" onClick={() => void act(key, (c) => c.setOnSale(pass.id, !pass.onSale))}>
          {pass.onSale ? "Stop selling" : "Sell again"}
        </ActButton>
      </div>
      <Problem for={key} />
    </PassCard>
  );
}

export function StudioPasses({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { go, to, act } = desk;
  const [giving, setGiving] = useState<StudioPass | null>(null);
  const passes = [...book.passes].sort((a, b) => Number(b.onSale) - Number(a.onSale));
  return (
    <>
      <Head title="Passes" note="What you sell. Each one says what people get, for how long, and who on your team is paid for it.">
        <Link to={to("/app/studio/passes/new")} onNavigate={go} className="lg-btn lg-btn-gold">
          Create a pass
        </Link>
      </Head>
      {passes.length ? (
        <div className="ws-grid">
          {passes.map((p) => (
            <StudioPassCard key={p.id} pass={p} book={book} onGive={() => setGiving(p)} />
          ))}
        </div>
      ) : (
        <Empty title="You haven’t made a pass yet">
          <p>A pass is what people buy: a month of classes, five visits, one evening. Create your own, or start from three examples and change them.</p>
          <ActButton id="examples" doing="Creating them…" onClick={() => void act("examples", (c) => addExamples(c), { sound: "approve" })}>
            Add example passes
          </ActButton>
          <Problem for="examples" />
        </Empty>
      )}
      {giving && <GiveSheet pass={giving} onClose={() => setGiving(null)} />}
      <Freshness live={desk.book} />
    </>
  );
}
