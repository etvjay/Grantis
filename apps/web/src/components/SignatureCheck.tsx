import { useState } from "react";
import { DownloadSimpleIcon, SealCheckIcon, WarningOctagonIcon } from "@phosphor-icons/react";
import {
  RECEIPT_CHECKER_CONTRACT_ID,
  getSignedReceipt,
  receiptMatchesOrder,
  verifyEscrowReceipt,
  verifyReceiptOnStellar,
  type ReceiptCheck,
  type SignedEscrowReceipt,
} from "@grantis-stellar/sdk/escrow";
import { play } from "../landing/sound";
import { Link } from "../routing/router";
import { orderNumber } from "@grantis-stellar/sdk/studio";
import { findOrder } from "../app/desk/client";
import { crossChainEscrow, escrow } from "../wallets/escrowClient";

type Result =
  | { kind: "idle" | "checking" | "unreachable" }
  | { kind: "good" | "bad" | "stale"; receipt: SignedEscrowReceipt; check: ReceiptCheck };

/** What Stellar itself said about the signatures: on the real receipt, then on a copy we changed. */
type Ruling = "idle" | "asking" | "yes" | "no" | "unreachable";

/** Reads the order and its signed receipt side by side, and compares the two. */
async function checkOnce(receiptId: string) {
  const [prefix, key] = receiptId.split("_");
  const [receipt, order] = await Promise.all([
    getSignedReceipt(receiptId),
    prefix === "order"
      ? findOrder(orderNumber(key) ?? 0).then((found) => found?.order ?? null)
      : prefix === "xesc"
        ? crossChainEscrow.getOrder(key)
        : escrow.getOrder(key),
  ]);
  if (!receipt || !order) throw new Error("Not there yet");
  return { receipt, check: verifyEscrowReceipt(receipt), matches: receiptMatchesOrder(receipt, order) };
}

function download(receipt: SignedEscrowReceipt) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `grantis-receipt-${receipt.facts.receiptId.slice(0, 16)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Lets anyone holding a receipt link check that Grantis signed it and that Stellar agrees. */
export function SignatureCheck({ receiptId, onNavigate }: { receiptId: string; onNavigate: (to: string) => void }) {
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const [real, setReal] = useState<Ruling>("idle");
  const [fake, setFake] = useState<Ruling>("idle");

  async function run() {
    setResult({ kind: "checking" });
    try {
      let seen = await checkOnce(receiptId);
      // The order may have been answered between the two reads. Look once more before worrying anyone.
      if (seen.check.valid && !seen.matches) seen = await checkOnce(receiptId);
      const { receipt, check, matches } = seen;
      const kind = !check.valid ? "bad" : matches ? "good" : "stale";
      play(kind === "good" ? "approve" : "decline");
      setResult({ kind, receipt, check });
    } catch {
      setResult({ kind: "unreachable" });
    }
  }

  /** Protocol 30 lets a contract check ML-DSA signatures, so Stellar can answer without our code in between. */
  async function askStellar(say: (ruling: Ruling) => void, changed: boolean) {
    say("asking");
    try {
      const receipt = "receipt" in result ? result.receipt : await getSignedReceipt(receiptId);
      if (!receipt) throw new Error("Not there yet");
      const facts = changed ? { ...receipt.facts, amount: `9${receipt.facts.amount}` } : receipt.facts;
      const good = await verifyReceiptOnStellar({ ...receipt, facts });
      play(good === changed ? "decline" : "approve");
      say(good ? "yes" : "no");
    } catch {
      say("unreachable");
    }
  }

  const done = "receipt" in result ? result : null;
  const ruled = real === "yes" || real === "no";
  return (
    <section className="gr-sign" data-result={result.kind} aria-live="polite">
      <div className="gr-sign-head">
        {done && (done.kind === "good" ? <SealCheckIcon size={26} weight="duotone" aria-hidden="true" /> : <WarningOctagonIcon size={26} weight="duotone" aria-hidden="true" />)}
        <div>
          <h2>
            {done?.kind === "good"
              ? "Signed by Grantis, and Stellar agrees"
              : done?.kind === "stale"
                ? "The signature is good, but the order has changed"
                : done?.kind === "bad"
                  ? "This signature doesn’t check out"
                  : "Signed receipt"}
          </h2>
          <p>
            {done?.kind === "good"
              ? "We checked both signatures in your browser and compared the receipt with the order on Stellar."
              : done?.kind === "stale"
                ? "Stellar says something different now. Trust this page, and check the signature again in a moment."
                : done?.kind === "bad"
                  ? "Don’t rely on it. What this page shows about the order still comes straight from Stellar."
                  : result.kind === "unreachable"
                    ? "Couldn’t check just now. That says nothing about the receipt, so try again in a moment."
                    : "Proof you can keep: what Stellar says about this order, signed by Grantis."}
          </p>
        </div>
      </div>
      {done && (
        <dl className="gr-receipt-dl">
          <div className="gr-receipt-dl-row">
            <dt>Ed25519, the usual kind</dt>
            <dd>{done.check.ed25519 ? "Valid" : "Not valid"}</dd>
          </div>
          <div className="gr-receipt-dl-row">
            <dt>ML-DSA-65, built to resist quantum computers</dt>
            <dd>{done.check.mlDsa65 ? "Valid" : "Not valid"}</dd>
          </div>
        </dl>
      )}
      {ruled && (
        <dl className="gr-receipt-dl">
          <div className="gr-receipt-dl-row">
            <dt>Stellar’s own check, both signatures</dt>
            <dd>{real === "yes" ? "Valid" : "Not valid"}</dd>
          </div>
          {(fake === "yes" || fake === "no") && (
            <div className="gr-receipt-dl-row">
              <dt>A copy with the amount changed</dt>
              <dd>{fake === "no" ? "Refused" : "Valid"}</dd>
            </div>
          )}
        </dl>
      )}
      {real !== "idle" && real !== "asking" && (
        <p className="gr-sign-say">
          {real === "unreachable" || fake === "unreachable" ? (
            "Stellar didn’t answer just now. That says nothing about the receipt, so try again in a moment."
          ) : (
            <>
              <a className="gr-inline-link" href={`https://stellar.expert/explorer/testnet/contract/${RECEIPT_CHECKER_CONTRACT_ID}`} target="_blank" rel="noreferrer">
                A contract on Stellar
              </a>{" "}
              checked them, with the quantum-resistant check that arrived in Protocol 30. It was a free dry run, so nothing was recorded.
            </>
          )}
        </p>
      )}
      <div className="gr-sign-acts">
        {done?.kind === "good" ? (
          <button type="button" className="gr-btn-ghost" onClick={() => download(done.receipt)}>
            <DownloadSimpleIcon size={15} aria-hidden="true" />
            Download it
          </button>
        ) : (
          <button type="button" className="gr-btn-ghost" data-quiet disabled={result.kind === "checking"} onClick={() => void run()}>
            {result.kind === "checking" ? "Checking…" : result.kind === "idle" ? "Check signature" : "Check again"}
          </button>
        )}
        {real === "yes" ? (
          fake !== "no" && (
            <button type="button" className="gr-btn-ghost" data-quiet disabled={fake === "asking"} onClick={() => void askStellar(setFake, true)}>
              {fake === "asking" ? "Asking Stellar…" : "Try a changed copy"}
            </button>
          )
        ) : (
          <button type="button" className="gr-btn-ghost" data-quiet disabled={real === "asking"} onClick={() => void askStellar(setReal, false)}>
            {real === "asking" ? "Asking Stellar…" : "Check on Stellar"}
          </button>
        )}
        <Link to="/docs/signed-receipts" onNavigate={onNavigate} className="gr-inline-link">
          What this proves
        </Link>
      </div>
    </section>
  );
}
