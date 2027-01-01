import { useState } from "react";
import type { Wallets } from "../app/useWallets";
import { play } from "../landing/sound";
import { formatStellarEscrowError } from "../state/escrowStore";
import { approveEscrowOrder, crossChainSignedBy, declineEscrowOrder } from "../wallets/escrowClient";

/**
 * Orders on the plain escrow contracts don't belong to a studio in the app, so their receipt is
 * where the seller answers them. Shown only to the wallet that can.
 */
export function AnswerAsStudio({
  studio,
  orderKey,
  kind,
  wallets,
  onDone,
}: {
  studio: string;
  orderKey: string;
  kind: "stellar" | "crosschain";
  wallets: Wallets;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (wallets.stellar?.address !== studio && !wallets.testWallets.includes(studio)) return null;

  const answer = async (decision: "approve" | "decline") => {
    setBusy(decision);
    setProblem(null);
    try {
      if (kind === "crosschain") await crossChainSignedBy(studio)[decision](orderKey);
      else await (decision === "approve" ? approveEscrowOrder : declineEscrowOrder)(orderKey, studio);
      play(decision);
      onDone();
    } catch (error) {
      setProblem(formatStellarEscrowError(error, "action"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button type="button" className="gr-btn-copper" data-quiet disabled={busy !== null} onClick={() => void answer("approve")}>
        {busy === "approve" ? "Approving…" : "Approve"}
      </button>
      <button type="button" className="gr-btn-ghost" data-quiet disabled={busy !== null} onClick={() => void answer("decline")}>
        {busy === "decline" ? "Sending it back…" : "Decline"}
      </button>
      {problem && (
        <p role="alert" style={{ flexBasis: "100%", margin: 0 }}>
          {problem}
        </p>
      )}
    </>
  );
}
