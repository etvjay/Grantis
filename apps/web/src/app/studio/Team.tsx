import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import type { StudioBook, TeamMember } from "@grantis-stellar/sdk/studio";
import { useDesk } from "../desk/Desk";
import { earnedBy } from "../desk/stats";
import { byteLength, count, day, shortWallet, usdc } from "../desk/text";
import { ActButton, Empty, Field, Freshness, Head, Note, Problem, Sheet, Toggle } from "../ui/bits";

function MemberSheet({ member, onClose }: { member: TeamMember | null; onClose: () => void }) {
  const { act, read, me } = useDesk();
  const [name, setName] = useState(member?.name ?? "");
  const [role, setRole] = useState(member?.role ?? "");
  const [who, setWho] = useState(member?.address ?? "");
  const [limit, setLimit] = useState(member?.approvalsPerDay ?? 0);
  const [door, setDoor] = useState(member?.checksIn ?? true);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    setProblem(null);
    let wallet = who.trim();
    if (!StrKey.isValidEd25519PublicKey(wallet)) {
      const found = await read.findStudio(wallet).catch(() => null);
      if (!found) return setProblem("Use their @name, or a Stellar wallet address that starts with G.");
      wallet = found.owner;
    }
    if (wallet === me) return setProblem("That’s your own wallet. You can already do everything.");
    const ok = await act("member", (c) => c.saveMember({ wallet, name, role, approvalsPerDay: limit, checksIn: door }), { sound: "approve" });
    if (ok) onClose();
  };
  const fits = name.trim() && byteLength(name) <= 40 && byteLength(role) <= 40 && who.trim();

  return (
    <Sheet title={member ? `Change ${member.name}` : "Add someone"} onClose={onClose} onSubmit={() => void save()}>
      <div className="ws-two">
        <Field label="Name" hint="It’s public. A first name is fine.">
          {(p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada" autoComplete="off" />}
        </Field>
        <Field label="What they do">
          {(p) => <input {...p} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Instructor" autoComplete="off" list="ws-roles" />}
        </Field>
      </div>
      <datalist id="ws-roles">
        {["Instructor", "Front desk", "Manager", "Assistant"].map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <Field label="Where they get paid" hint="Their @name or Stellar wallet. They need it to sign in, too." problem={problem}>
        {(p) => <input {...p} value={who} readOnly={Boolean(member)} onChange={(e) => setWho(e.target.value)} placeholder="@ada or G…" autoComplete="off" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <Toggle checked={door} onChange={setDoor} label="Can let people in" hint="They can scan passes at the door." />
      <Toggle checked={limit > 0} onChange={(on) => setLimit(on ? 10 : 0)} label="Can answer orders for you" hint="They say yes or no. The money still goes to you, never to them." />
      {limit > 0 && (
        <Field label="Most approvals in a day" hint="The contract stops them at this number, whatever happens to their wallet.">
          {(p) => <input {...p} inputMode="numeric" value={limit || ""} onChange={(e) => setLimit(Math.min(10_000, Math.max(0, Math.floor(Number(e.target.value) || 0))))} />}
        </Field>
      )}
      <Note>You set their cut on each pass, under “Who gets paid”.</Note>
      <div className="ws-acts">
        <ActButton id="member" type="submit" kind="gold" doing="Saving…" disabled={!fits}>
          {member ? "Save" : "Add to the team"}
        </ActButton>
      </div>
      <Problem for="member" />
    </Sheet>
  );
}

export function StudioTeam({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { act, now } = desk;
  const [editing, setEditing] = useState<TeamMember | null | undefined>(undefined);
  const team = book.team.filter((m) => m.active);
  const since = now - 30 * 86_400;
  const recent = book.orders.filter((o) => o.closedAt >= since || o.status === "held");

  return (
    <>
      <Head title="Team" note="Who works with you, what they can do, and what they’ve been paid.">
        <button type="button" className="lg-btn lg-btn-gold" onClick={() => setEditing(null)}>
          Add someone
        </button>
      </Head>
      {team.length === 0 ? (
        <Empty title="It’s just you for now">
          <p>Add an instructor and give them a cut of a pass, and they’re paid the moment you approve someone. Or add a front desk who can answer orders up to a daily limit.</p>
        </Empty>
      ) : (
        <div className="ws-grid">
          {team.map((m) => {
            const earned = earnedBy(recent, m.address);
            const teaches = book.passes.flatMap((p) => p.terms.shares.filter((s) => s.to === m.address).map((s) => `${p.terms.title}, ${s.percent}%`));
            const key = `remove-${m.address}`;
            return (
              <article key={m.address} className="ws-card ws-member">
                <header>
                  <i aria-hidden="true">{m.name.slice(0, 1)}</i>
                  <div>
                    <h2>{m.name}</h2>
                    <span className="ws-dim">{m.role || "On the team"}</span>
                  </div>
                </header>
                <dl className="ws-facts">
                  <div>
                    <dt>Paid, 30 days</dt>
                    <dd>
                      {usdc(earned.paid)}
                      <small>{earned.sales ? `from ${count(earned.sales, "sale")}` : "No sales with a cut yet"}</small>
                      {earned.coming > 0n && <small>{usdc(earned.coming)} more if you approve who’s waiting</small>}
                    </dd>
                  </div>
                  <div>
                    <dt>Gets a cut of</dt>
                    <dd>{teaches.length ? teaches.map((t) => <small key={t}>{t}</small>) : "Nothing yet"}</dd>
                  </div>
                  <div>
                    <dt>Can</dt>
                    <dd>
                      {[m.approvalsPerDay > 0 && `approve ${m.approvalsPerDay} a day`, m.checksIn && "let people in"].filter(Boolean).join(", ") || "See what they earn"}
                    </dd>
                  </div>
                  <div>
                    <dt>Wallet</dt>
                    <dd>
                      <span title={m.address}>{shortWallet(m.address)}</span>
                      <small>since {day(m.since)}</small>
                    </dd>
                  </div>
                </dl>
                <div className="ws-pass-foot">
                  <button type="button" className="lg-btn lg-btn-sm" onClick={() => setEditing(m)}>
                    Change
                  </button>
                  <ActButton id={key} kind="small" doing="Removing…" onClick={() => void act(key, (c) => c.removeMember(m.address))}>
                    Remove
                  </ActButton>
                </div>
                <Problem for={key} />
              </article>
            );
          })}
        </div>
      )}
      {team.length > 0 && <Note>Removing someone stops cuts on new sales. They still get their part of orders that came in before.</Note>}
      {editing !== undefined && <MemberSheet member={editing} onClose={() => setEditing(undefined)} />}
      <Freshness live={desk.book} />
    </>
  );
}
