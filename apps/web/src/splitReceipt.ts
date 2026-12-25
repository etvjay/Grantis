export type SeatState = "reserved" | "completed" | "canceled";
export type EvidenceLabel = "Testnet confirmed" | "Local test" | "Example";

export interface SponsorRoundSummary {
  openingBudget: string;
  available: string;
  reserved: string;
  spent: string;
  returned: string;
  lastLedger: string;
}

export interface SplitReceipt {
  id: string;
  merchantHandle: string;
  workshopTitle: string;
  networkLabel: string;
  contractId: string;
  seatPrice: string;
  studentPaid: string;
  sponsorReserved: string;
  studentRefundAddress: string;
  sponsorRoundLabel: string;
  cutoffLabel: string;
  state: SeatState;
  withdrawnToSponsor: boolean;
  evidenceLabel: EvidenceLabel;
  promisedLine: string;
  confirmedLine: string;
  stillOwedLine: string;
  nextActor: string;
  nextActionText: string;
  round: SponsorRoundSummary;
  evidenceNote: string;
  txHash: string | null;
}

export const SPONSORED_CONTRACT_ID =
  "CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO";

export const SPLIT_RECEIPT_FIXTURES: Record<SeatState, SplitReceipt> = {
  reserved: {
    id: "#S-014",
    merchantHandle: "@studio",
    workshopTitle: "CERAMICS WORKSHOP",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "10",
    studentPaid: "5",
    sponsorReserved: "5",
    studentRefundAddress: "GSTU...4X9K",
    sponsorRoundLabel: "Round #2026-W52",
    cutoffLabel: "2026-12-29 18:00 UTC",
    state: "reserved",
    withdrawnToSponsor: false,
    evidenceLabel: "Example",
    promisedLine: "1 funded seat (30-day access pass on completion)",
    confirmedLine: "You paid 5 · Sponsor reserved 5 · Aid approved",
    stillOwedLine: "Studio decision after cutoff",
    nextActor: "Studio",
    nextActionText: "No action needed from you. Watch this same receipt link for updates.",
    round: {
      openingBudget: "5",
      available: "0",
      reserved: "5",
      spent: "0",
      returned: "0",
      lastLedger: "Fixture (not live)",
    },
    evidenceNote:
      "Prevents reuse of a nullifier within its round. Does not verify identity, prove ZK eligibility, or store aid documents.",
    txHash: null,
  },
  completed: {
    id: "#S-014",
    merchantHandle: "@studio",
    workshopTitle: "CERAMICS WORKSHOP",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "10",
    studentPaid: "5",
    sponsorReserved: "5",
    studentRefundAddress: "GSTU...4X9K",
    sponsorRoundLabel: "Round #2026-W52",
    cutoffLabel: "2026-12-29 18:00 UTC",
    state: "completed",
    withdrawnToSponsor: false,
    evidenceLabel: "Example",
    promisedLine: "1 funded seat (30-day access pass on completion)",
    confirmedLine: "Studio · 10 settled (5 yours + 5 sponsor)",
    stillOwedLine: "Pass activation checked separately via getOrderGrant(orderKey)",
    nextActor: "None",
    nextActionText: "Seat payment settled. Receipt is read-only — not a pass or permission to act.",
    round: {
      openingBudget: "5",
      available: "0",
      reserved: "0",
      spent: "5",
      returned: "0",
      lastLedger: "Fixture (not live)",
    },
    evidenceNote:
      "Studio received 10 total (5 student + 5 sponsor). Only the 5 sponsor share enters sponsor spent totals.",
    txHash: null,
  },
  canceled: {
    id: "#S-014",
    merchantHandle: "@studio",
    workshopTitle: "CERAMICS WORKSHOP",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "10",
    studentPaid: "5",
    sponsorReserved: "5",
    studentRefundAddress: "GSTU...4X9K",
    sponsorRoundLabel: "Round #2026-W52",
    cutoffLabel: "2026-12-29 18:00 UTC",
    state: "canceled",
    withdrawnToSponsor: false,
    evidenceLabel: "Example",
    promisedLine: "1 funded seat (canceled before completion)",
    confirmedLine: "5 returned to your refund address · 5 restored to sponsor round",
    stillOwedLine: "0 owed to you · Unused sponsor budget stays available until withdrawn",
    nextActor: "Sponsor / Anyone after cutoff",
    nextActionText:
      "Admin cancels before cutoff; anyone may cancel after cutoff. The clock alone does not execute a refund.",
    round: {
      openingBudget: "5",
      available: "5",
      reserved: "0",
      spent: "0",
      returned: "0",
      lastLedger: "Fixture (not live)",
    },
    evidenceNote:
      "You paid 5, so canceling returns 5 (never 10). Sponsor's 5 returns to Available first; Returned only rises after a separate withdrawal.",
    txHash: null,
  },
};
