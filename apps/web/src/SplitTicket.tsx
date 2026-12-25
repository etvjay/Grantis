import { useState } from "react";
import {
  LIVE_V6_TESTNET_RECEIPTS,
  SPLIT_RECEIPT_FIXTURES,
  type SeatState,
  type SplitReceipt,
} from "./splitReceipt";
import "./splitTicket.css";

function FundingSplit({ receipt }: { receipt: SplitReceipt }) {
  const isCanceled = receipt.state === "canceled";
  const isCompleted = receipt.state === "completed";

  const seamLabel = isCompleted
    ? `Studio · ${receipt.seatPrice}`
    : isCanceled
      ? "Separated"
      : "1 funded seat";

  const youDest = isCanceled
    ? `Refund → ${receipt.studentRefundAddress}`
    : isCompleted
      ? "Settled to studio"
      : "Escrowed for seat";

  const sponsorDest = isCanceled
    ? receipt.withdrawnToSponsor
      ? "Returned to sponsor · 5"
      : "Back to sponsor round · 5"
    : isCompleted
      ? "Settled to studio"
      : "Reserved in round";

  return (
    <div className="funding-split" aria-label="Funding split arithmetic">
      <div className={`funding-strips ${isCanceled ? "canceled" : ""}`}>
        <div className="strip strip-you">
          <span className="strip-label">You (Cobalt)</span>
          <span className="strip-amount">{receipt.studentPaid} USDC</span>
          <span className="strip-dest">{youDest}</span>
        </div>

        <div className="perforation" role="separator" aria-label={seamLabel}>
          {seamLabel}
        </div>

        <div className="strip strip-sponsor">
          <span className="strip-label">Sponsor (Hatched Amber)</span>
          <span className="strip-amount">{receipt.sponsorReserved} USDC</span>
          <span className="strip-dest">{sponsorDest}</span>
        </div>
      </div>

      <p className="funding-equation">
        {isCanceled
          ? `Canceled: ${receipt.studentPaid} returns to your refund address (never ${receipt.seatPrice}); ${receipt.sponsorReserved} returns to the sponsor round.`
          : isCompleted
            ? `Completed: ${receipt.studentPaid} + ${receipt.sponsorReserved} = ${receipt.seatPrice} test USDC settled to ${receipt.merchantHandle}.`
            : `You paid ${receipt.studentPaid} + Sponsor reserved ${receipt.sponsorReserved} = Seat ${receipt.seatPrice} test USDC.`}
      </p>
    </div>
  );
}

function NextAction({ receipt }: { receipt: SplitReceipt }) {
  return (
    <div className="next-action-box" aria-live="polite">
      <strong>Next ({receipt.nextActor}):</strong> {receipt.nextActionText}
    </div>
  );
}

function EvidenceDrawer({ receipt }: { receipt: SplitReceipt }) {
  return (
    <details className="evidence-drawer">
      <summary>See evidence ({receipt.evidenceLabel})</summary>
      <div style={{ marginTop: 8, display: "grid", gap: 4 }}>
        <div>
          <strong>Network:</strong> {receipt.networkLabel}
        </div>
        <div>
          <strong>Contract:</strong>{" "}
          <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {receipt.contractId}
          </span>
        </div>
        <div>
          <strong>Cutoff:</strong> {receipt.cutoffLabel}
        </div>
        <div>
          <strong>Evidence level:</strong> {receipt.evidenceLabel}
        </div>
        <div>
          <strong>Tx:</strong>{" "}
          {receipt.explorerUrl && receipt.txHash ? (
            <a href={receipt.explorerUrl} target="_blank" rel="noreferrer">
              {receipt.txHash.slice(0, 12)}...{receipt.txHash.slice(-8)}
            </a>
          ) : (
            receipt.txHash ?? "Fixture — no live transaction submitted"
          )}
        </div>
        {receipt.stepLinks && receipt.stepLinks.length > 0 && (
          <div style={{ marginTop: 4, display: "grid", gap: 3 }}>
            <strong>Confirmed steps:</strong>
            {receipt.stepLinks.map((s) => (
              <div key={s.txHash}>
                • {s.label}:{" "}
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.txHash.slice(0, 10)}...{s.txHash.slice(-6)}
                </a>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 4 }}>{receipt.evidenceNote}</div>
      </div>
    </details>
  );
}

export function SplitTicket() {
  const [sourceMode, setSourceMode] = useState<"example" | "live">("live");
  const [fixtureState, setFixtureState] = useState<SeatState>("canceled");
  const [withdrawn, setWithdrawn] = useState(false);

  const sourceMap = sourceMode === "live" ? LIVE_V6_TESTNET_RECEIPTS : SPLIT_RECEIPT_FIXTURES;
  const base = sourceMap[fixtureState];
  const receipt: SplitReceipt =
    sourceMode === "example" && fixtureState === "canceled" && withdrawn
      ? {
          ...base,
          withdrawnToSponsor: true,
          confirmedLine:
            "5 returned to your refund address · 5 withdrawn back to sponsor",
          round: {
            ...base.round,
            available: "0",
            returned: "5",
          },
        }
      : base;

  const stateTitle =
    receipt.state === "reserved"
      ? "Seat reserved"
      : receipt.state === "completed"
        ? "Seat completed"
        : receipt.withdrawnToSponsor
          ? "Canceled · budget returned"
          : "Seat canceled";

  function selectFixture(next: SeatState) {
    setFixtureState(next);
    if (next !== "canceled") setWithdrawn(false);
  }

  return (
    <section className="ticket-shell" aria-label="Workshop ticket split receipt">
      <div className="ticket-controls" role="tablist" aria-label="Receipt state fixtures">
        <button
          type="button"
          className={`ticket-chip ${sourceMode === "live" ? "active" : ""}`}
          onClick={() => {
            setSourceMode("live");
            setFixtureState("canceled");
            setWithdrawn(false);
          }}
        >
          Live V6 Testnet
        </button>
        <button
          type="button"
          className={`ticket-chip ${sourceMode === "example" ? "active" : ""}`}
          onClick={() => {
            setSourceMode("example");
            setFixtureState("reserved");
            setWithdrawn(false);
          }}
        >
          Example (5+5=10)
        </button>
        {(["reserved", "completed", "canceled"] as SeatState[]).map((st) => (
          <button
            key={st}
            type="button"
            role="tab"
            aria-selected={fixtureState === st}
            className={`ticket-chip ${fixtureState === st ? "active" : ""}`}
            onClick={() => selectFixture(st)}
          >
            {st === "reserved" ? "Reserved" : st === "completed" ? "Completed" : "Canceled"}
          </button>
        ))}

        <button
          type="button"
          className="ticket-btn secondary"
          style={{ marginLeft: "auto" }}
          onClick={() => {
            setFixtureState("canceled");
            setWithdrawn(false);
          }}
        >
          Preview a cancellation
        </button>
      </div>

      <div className="ticket-layout">
        <article className="ticket-paper">
          <div className="ticket-top">
            <span className="ticket-eyebrow">
              {receipt.merchantHandle} / {receipt.workshopTitle}
            </span>
            <span className="ticket-badge example">{receipt.evidenceLabel} · {receipt.networkLabel}</span>
          </div>

          <div className="ticket-heading">
            <h2>{stateTitle}</h2>
            <span className="ticket-order-id">{receipt.id}</span>
          </div>

          <FundingSplit receipt={receipt} />

          <div className="receipt-rows">
            <div className="receipt-row">
              <strong>Promised</strong>
              <span>{receipt.promisedLine}</span>
            </div>
            <div className="receipt-row">
              <strong>Confirmed</strong>
              <span>{receipt.confirmedLine}</span>
            </div>
            <div className="receipt-row">
              <strong>Still owed</strong>
              <span>{receipt.stillOwedLine}</span>
            </div>
          </div>

          <NextAction receipt={receipt} />

          <div className="ticket-actions">
            {fixtureState === "canceled" && !withdrawn && (
              <button
                type="button"
                className="ticket-btn"
                onClick={() => setWithdrawn(true)}
              >
                Simulate post-cutoff withdrawal (5 → sponsor)
              </button>
            )}
            <button
              type="button"
              className="ticket-btn secondary"
              onClick={() => selectFixture("reserved")}
            >
              Reset fixture
            </button>
          </div>

          <EvidenceDrawer receipt={receipt} />
        </article>

        <aside className="round-panel" aria-label="Sponsor round summary">
          <h3>Sponsor round · {receipt.sponsorRoundLabel}</h3>
          <p style={{ margin: 0, fontSize: 12, color: "#575145" }}>
            Aggregate funding only — no applicant roster or aid documents. Student contributions
            never enter sponsor spend totals.
          </p>

          <div className="round-grid">
            <div className="round-stat">
              <span>Available</span>
              <strong>{receipt.round.available} USDC</strong>
            </div>
            <div className="round-stat">
              <span>Reserved</span>
              <strong>{receipt.round.reserved} USDC</strong>
            </div>
            <div className="round-stat">
              <span>Spent</span>
              <strong>{receipt.round.spent} USDC</strong>
            </div>
            <div className="round-stat">
              <span>Returned</span>
              <strong>{receipt.round.returned} USDC</strong>
            </div>
          </div>

          <div style={{ fontSize: 12, color: "#575145", marginTop: 6 }}>
            <strong>Opening budget:</strong> {receipt.round.openingBudget} test USDC
            <br />
            <strong>Last confirmed ledger:</strong> {receipt.round.lastLedger}
            <br />
            <strong>Refund destination:</strong> fixed to original sponsor account (not editable)
          </div>
        </aside>
      </div>
    </section>
  );
}
