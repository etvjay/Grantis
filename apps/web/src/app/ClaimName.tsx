import { useState, type FormEvent } from "react";
import { play } from "../landing/sound";
import { formatStellarEscrowError } from "../state/escrowStore";

/** Turns a long checkout link into /@maya, in one signature. */
export function ClaimName({ onClaim }: { onClaim: (name: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await onClaim(text);
      play("approve");
    } catch (error) {
      setProblem(formatStellarEscrowError(error, "action"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ap-claim" onSubmit={(e) => void submit(e)}>
      <label htmlFor="ap-claim-name">Claim a name for a shorter link</label>
      <div>
        <span aria-hidden="true">@</span>
        <input
          id="ap-claim-name"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/^@/, "").toLowerCase())}
          placeholder="maya"
          maxLength={32}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <button type="submit" className="lg-btn" data-quiet disabled={busy || text.trim().length < 2}>
          {busy ? "Claiming…" : "Claim"}
        </button>
      </div>
      <p role={problem ? "alert" : undefined} data-problem={problem ? "" : undefined}>
        {problem ?? "First come, first served. It’s public, and recorded on Stellar."}
      </p>
    </form>
  );
}
