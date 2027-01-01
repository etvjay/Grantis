import { useMemo, useState } from "react";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import type { PassTerms, StudioBook, StudioPass } from "@grantis-stellar/sdk/studio";
import { usdcUnits } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { DAY, byteLength, count, usdc } from "../desk/text";
import { ActButton, Card, Empty, Field, Head, Note, Problem, Toggle } from "../ui/bits";
import { PassCard } from "../ui/PassCard";
import { BLANK } from "./examples";

/** A time as the browser's date field writes it, in the visitor's own zone. */
const toField = (time: number) => {
  if (!time) return "";
  const at = new Date(time * 1000);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromField = (text: string) => (text ? Math.floor(new Date(text).getTime() / 1000) : 0);
const whole = (text: string) => Math.max(0, Math.floor(Number(text) || 0));

/** What's wrong with the terms, by field. The contract checks all of this again. */
export function problemsWith(t: PassTerms, now: number): Partial<Record<keyof PassTerms, string>> {
  const out: Partial<Record<keyof PassTerms, string>> = {};
  const soon = (time: number) => time > now && time <= now + 60 * DAY;
  if (!t.title.trim()) out.title = "Give it a name.";
  else if (byteLength(t.title) > 60) out.title = "Keep it under 60 characters.";
  if (byteLength(t.about) > 500) out.about = "Keep it under 500 characters.";
  if (t.includes.some((line) => byteLength(line) > 80)) out.includes = "Keep each line under 80 characters.";
  try {
    if (usdcUnits(t.price) % 10n) out.price = "Use up to six decimals.";
  } catch {
    out.price = "Enter an amount, such as 10 or 2.50.";
  }
  if (t.days < 1 || t.days > 90) out.days = "From 1 to 90 days.";
  if (t.startsAt && !soon(t.startsAt)) out.startsAt = "Pick a time in the next 60 days.";
  if (t.joinBy && !soon(t.joinBy)) out.joinBy = "Pick a time in the next 60 days.";
  else if (t.joinBy && t.startsAt && t.joinBy > t.startsAt) out.joinBy = "This has to come before it starts.";
  if (t.minPeople && !t.joinBy) out.joinBy = "Pick the last day to join, so people know when they’ll hear.";
  if (t.places && t.minPeople > t.places) out.minPeople = "That’s more than the places you have.";
  if (t.shares.reduce((n, s) => n + s.percent, 0) > 100) out.shares = "The cuts add up to more than 100%.";
  else if (t.shares.some((s) => s.percent <= 0)) out.shares = "Each cut has to be more than zero.";
  return out;
}

export function PassForm({ book, pass }: { book: StudioBook; pass?: StudioPass }) {
  const { act, go, to, now } = useDesk();
  const [t, setT] = useState<PassTerms>(() => {
    if (!pass) return BLANK;
    const { terms } = pass;
    return { ...terms, includes: terms.includes.length ? terms.includes : [""] };
  });
  const [tried, setTried] = useState(false);
  const set = (change: Partial<PassTerms>) => setT((v) => ({ ...v, ...change }));
  const clean = useMemo<PassTerms>(() => ({ ...t, includes: t.includes.map((l) => l.trim()).filter(Boolean) }), [t]);
  const wrong = problemsWith(clean, now);
  const show = (field: keyof PassTerms) => (tried ? wrong[field] : undefined);
  const team = book.team.filter((m) => m.active);
  const free = team.filter((m) => !t.shares.some((s) => s.to === m.address));
  const price = wrong.price ? 0n : usdcUnits(t.price);
  const cut = (percent: number) => (price * BigInt(Math.round(percent * 100))) / 10_000n;
  const mine = price - t.shares.reduce((n, s) => n + cut(s.percent), 0n);

  const save = async () => {
    setTried(true);
    if (Object.keys(wrong).length) return;
    const saved = await act("pass", (c) => c.savePass(clean, pass?.id), { sound: "approve" });
    if (saved) go(to("/app/studio/passes"));
  };

  return (
    <>
      <Head title={pass ? "Change this pass" : "Create a pass"} note={pass ? "People who already bought it keep the deal they paid for. This changes it for everyone after them." : "Say exactly what someone gets. That’s what they’ll be paying for."} />
      <div className="ws-cols">
        <form
          className="ws-stack"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Card title="What it is">
            <div className="ws-form">
              <Field label="Name" problem={show("title")}>
                {(p) => <input {...p} value={t.title} onChange={(e) => set({ title: e.target.value })} placeholder="Design Systems Cohort" autoComplete="off" />}
              </Field>
              <Field label="Why someone would want it" problem={show("about")}>
                {(p) => <textarea {...p} value={t.about} onChange={(e) => set({ about: e.target.value })} placeholder="Thirty days of building a design system with a small group." />}
              </Field>
              <div className="ws-field">
                <span className="ws-legend" id="gets">What they get</span>
                {t.includes.map((line, i) => (
                  <span className="ws-line" key={i}>
                    <input
                      className="ws-input"
                      aria-label={`What they get, line ${i + 1}`}
                      value={line}
                      onChange={(e) => set({ includes: t.includes.map((l, n) => (n === i ? e.target.value : l)) })}
                      placeholder={["Two live classes a week", "A critique of your own work", "The studio, whenever it’s open"][i] ?? "Something else"}
                    />
                    {t.includes.length > 1 && (
                      <button type="button" className="lg-icon-btn" aria-label={`Remove line ${i + 1}`} onClick={() => set({ includes: t.includes.filter((_, n) => n !== i) })}>
                        <XIcon size={14} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
                {show("includes") && <small data-problem="">{show("includes")}</small>}
                {t.includes.length < 8 && (
                  <button type="button" className="lg-btn lg-btn-sm ap-with-icon ws-self" onClick={() => set({ includes: [...t.includes, ""] })}>
                    <PlusIcon size={14} aria-hidden="true" /> Add a line
                  </button>
                )}
              </div>
            </div>
          </Card>

          <Card title="Price and time">
            <div className="ws-form">
              <div className="ws-two">
                <Field label="Price in USDC" hint="0 makes it free. You still say yes or no." problem={show("price")}>
                  {(p) => <input {...p} inputMode="decimal" value={t.price} onChange={(e) => set({ price: e.target.value.replace(",", ".") })} />}
                </Field>
                <Field label="Lasts, in days" hint="From 1 to 90." problem={show("days")}>
                  {(p) => <input {...p} inputMode="numeric" value={t.days || ""} onChange={(e) => set({ days: whole(e.target.value) })} />}
                </Field>
              </div>
              <div className="ws-two">
                <Field label="Visits" hint="0 means as often as they like.">
                  {(p) => <input {...p} inputMode="numeric" value={t.visits} onChange={(e) => set({ visits: whole(e.target.value) })} />}
                </Field>
                <Field label="Places" hint="0 means no limit.">
                  {(p) => <input {...p} inputMode="numeric" value={t.places} onChange={(e) => set({ places: whole(e.target.value) })} />}
                </Field>
              </div>
              <Toggle
                checked={t.startsAt > 0}
                onChange={(on) => set({ startsAt: on ? Math.floor(now / 3_600) * 3_600 + 14 * DAY : 0 })}
                label="It happens on a date"
                hint="For a class, a workshop or an event. Otherwise it starts when you say yes."
              />
              {t.startsAt > 0 && (
                <Field label="Starts" problem={show("startsAt")}>
                  {(p) => <input {...p} type="datetime-local" value={toField(t.startsAt)} onChange={(e) => set({ startsAt: fromField(e.target.value) })} />}
                </Field>
              )}
              <Toggle
                checked={t.minPeople > 0}
                onChange={(on) => set(on ? { minPeople: 5, joinBy: t.joinBy || (t.startsAt ? t.startsAt - 2 * DAY : now + 7 * DAY) } : { minPeople: 0, joinBy: 0 })}
                label="It only goes ahead if enough people join"
                hint="If they don’t, everyone can take their money back, and you can’t approve anyone."
              />
              {t.minPeople > 0 && (
                <div className="ws-two">
                  <Field label="People needed" problem={show("minPeople")}>
                    {(p) => <input {...p} inputMode="numeric" value={t.minPeople || ""} onChange={(e) => set({ minPeople: Math.max(1, whole(e.target.value)) })} />}
                  </Field>
                  <Field label="Last day to join" problem={show("joinBy")}>
                    {(p) => <input {...p} type="datetime-local" value={toField(t.joinBy)} onChange={(e) => set({ joinBy: fromField(e.target.value) })} />}
                  </Field>
                </div>
              )}
            </div>
          </Card>

          <Card title="Who gets paid">
            {team.length === 0 ? (
              <Empty title="All of it goes to you">
                <p>
                  Add an instructor to your <Link to={to("/app/studio/team")} onNavigate={go}>team</Link> first, and you can give them a cut of every sale here.
                </p>
              </Empty>
            ) : (
              <div className="ws-form">
                {t.shares.map((s) => {
                  const who = team.find((m) => m.address === s.to);
                  return (
                    <div className="ws-share" key={s.to}>
                      <span className="ws-grow">
                        <strong>{who?.name ?? "Someone who left"}</strong>
                        <small>{wrong.price ? "" : `${usdc(cut(s.percent))} of each sale`}</small>
                      </span>
                      <label>
                        <span className="lg-sr">{`Cut for ${who?.name ?? "this person"}, in percent`}</span>
                        <input
                          className="ws-input"
                          inputMode="decimal"
                          value={s.percent || ""}
                          onChange={(e) => set({ shares: t.shares.map((x) => (x.to === s.to ? { ...x, percent: Math.min(100, Math.round((Number(e.target.value) || 0) * 100) / 100) } : x)) })}
                          placeholder="%"
                        />
                      </label>
                      <button type="button" className="lg-icon-btn" aria-label={`Remove ${who?.name ?? "this person"}`} onClick={() => set({ shares: t.shares.filter((x) => x.to !== s.to) })}>
                        <XIcon size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
                {free.length > 0 && t.shares.length < 5 && (
                  <Field label={t.shares.length ? "Add another person" : "Give someone a cut"}>
                    {(p) => (
                      <select {...p} value="" onChange={(e) => e.target.value && set({ shares: [...t.shares, { to: e.target.value, percent: 30 }] })}>
                        <option value="">Choose from your team</option>
                        {free.map((m) => (
                          <option key={m.address} value={m.address}>
                            {m.name}
                            {m.role && `, ${m.role}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                )}
                {show("shares") && <p className="ws-problem">{wrong.shares}</p>}
                <div className="ws-split">
                  <h3>From one sale</h3>
                  {t.shares.map((s) => (
                    <p key={s.to}>
                      <span>{team.find((m) => m.address === s.to)?.name ?? "Someone who left"}</span>
                      <strong className="ws-num">{usdc(cut(s.percent))}</strong>
                    </p>
                  ))}
                  <p>
                    <span>You</span>
                    <strong className="ws-num">{usdc(mine > 0n ? mine : 0n)}</strong>
                  </p>
                </div>
                <Note>Everyone is paid in the same transaction as your yes. Nobody has to trust anyone to pay them later.</Note>
              </div>
            )}
          </Card>

          <div className="ws-acts">
            <ActButton id="pass" type="submit" kind="gold" doing="Saving it…">
              {pass ? "Save the changes" : "Put it on sale"}
            </ActButton>
            <Link to={to("/app/studio/passes")} onNavigate={go} className="lg-btn">
              Back
            </Link>
          </div>
          {tried && Object.keys(wrong).length > 0 && (
            <p className="ws-problem" role="alert">
              {count(Object.keys(wrong).length, "thing needs", "things need")} another look above.
            </p>
          )}
          <Problem for="pass" />
        </form>

        <div className="ws-stick">
          <p className="ws-dim ws-above">How buyers will see it</p>
          <PassCard id={pass?.id ?? 66} terms={{ ...clean, price: wrong.price ? "0" : clean.price }} />
        </div>
      </div>
    </>
  );
}
