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
  explorerUrl?: string | null;
  stepLinks?: Array<{ label: string; txHash: string; url: string }>;
}

export const SPONSORED_CONTRACT_ID =
  "CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO";

export const LIVE_V6_TESTNET_RECEIPTS: Record<SeatState, SplitReceipt> = {
  reserved: {
    id: "#SEAT-LIVE",
    merchantHandle: "@studio",
    workshopTitle: "SPONSORED SEAT (LIVE)",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "4",
    studentPaid: "2",
    sponsorReserved: "2",
    studentRefundAddress: "GAQN...JWQ3",
    sponsorRoundLabel: "Live Round 84d2...6f1c",
    cutoffLabel: "2026-12-25 (live cutoff elapsed)",
    state: "reserved",
    withdrawnToSponsor: false,
    evidenceLabel: "Testnet confirmed",
    promisedLine: "1 funded seat (scaled 2+2=4 to match live wallet balances)",
    confirmedLine: "Student paid 2 · Sponsor reserved 2 · Nullifier recorded",
    stillOwedLine: "Studio decision or cancellation",
    nextActor: "Studio",
    nextActionText: "Reserve confirmed on Stellar Testnet. Duplicate nullifier reverted Error(Contract, #9).",
    round: {
      openingBudget: "2",
      available: "0",
      reserved: "2",
      spent: "0",
      returned: "0",
      lastLedger: "Stellar Testnet confirmed",
    },
    evidenceNote:
      "Prevents reuse of a nullifier within its round. Does not verify identity, prove ZK eligibility, or store aid documents.",
    txHash: "f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
    explorerUrl: "https://stellar.expert/explorer/testnet/tx/f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
    stepLinks: [
      {
        label: "create_round (2.0 sponsor escrowed)",
        txHash: "1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a",
        url: "https://stellar.expert/explorer/testnet/tx/1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a",
      },
      {
        label: "reserve_seat (2.0 student paid)",
        txHash: "f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
        url: "https://stellar.expert/explorer/testnet/tx/f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
      },
    ],
  },
  completed: {
    id: "#SEAT-LIVE",
    merchantHandle: "@studio",
    workshopTitle: "SPONSORED SEAT (UNIT TEST)",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "10",
    studentPaid: "5",
    sponsorReserved: "5",
    studentRefundAddress: "Local test account",
    sponsorRoundLabel: "Cargo unit test",
    cutoffLabel: "Unit test clock",
    state: "completed",
    withdrawnToSponsor: false,
    evidenceLabel: "Local test",
    promisedLine: "1 funded seat (5 + 5 = 10)",
    confirmedLine: "Studio · 10 settled (proven in Cargo unit test, not live tx)",
    stillOwedLine: "None — contract balance conserved at 0",
    nextActor: "None",
    nextActionText: "Completion path is proven in contracts/stellar-sponsored-seat Cargo tests (2/2).",
    round: {
      openingBudget: "5",
      available: "0",
      reserved: "0",
      spent: "5",
      returned: "0",
      lastLedger: "Local Cargo test",
    },
    evidenceNote: "Live testnet run executed reserve → cancel → withdraw; completion is proven by local Cargo unit tests.",
    txHash: null,
  },
  canceled: {
    id: "#SEAT-LIVE",
    merchantHandle: "@studio",
    workshopTitle: "SPONSORED SEAT (LIVE)",
    networkLabel: "STELLAR TESTNET",
    contractId: SPONSORED_CONTRACT_ID,
    seatPrice: "4",
    studentPaid: "2",
    sponsorReserved: "2",
    studentRefundAddress: "GAQN...JWQ3",
    sponsorRoundLabel: "Live Round 84d2...6f1c",
    cutoffLabel: "2026-12-25 (live cutoff elapsed)",
    state: "canceled",
    withdrawnToSponsor: true,
    evidenceLabel: "Testnet confirmed",
    promisedLine: "1 funded seat (canceled live on Stellar Testnet)",
    confirmedLine: "2 returned to student · 2 withdrawn back to @pilot (contract balance = 0)",
    stillOwedLine: "0 owed · @pilot 7.0 · student 3.0 · contract 0",
    nextActor: "None",
    nextActionText: "All funds returned and conserved to the exact stroop on Stellar Testnet.",
    round: {
      openingBudget: "2",
      available: "0",
      reserved: "0",
      spent: "0",
      returned: "2",
      lastLedger: "Stellar Testnet confirmed",
    },
    evidenceNote:
      "Student received exact 2 (not 4). Sponsor budget returned to Available on cancel, then Returned after separate post-cutoff withdraw_unused_budget.",
    txHash: "6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a",
    explorerUrl: "https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a",
    stepLinks: [
      {
        label: "create_round (2.0 sponsor escrowed)",
        txHash: "1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a",
        url: "https://stellar.expert/explorer/testnet/tx/1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a",
      },
      {
        label: "reserve_seat (2.0 student paid)",
        txHash: "f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
        url: "https://stellar.expert/explorer/testnet/tx/f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2",
      },
      {
        label: "cancel_seat (2.0 refunded to student)",
        txHash: "d50e303bacee4c6ae88b30c40856e5f07b981f64679448b67203274b2dfcd3fe",
        url: "https://stellar.expert/explorer/testnet/tx/d50e303bacee4c6ae88b30c40856e5f07b981f64679448b67203274b2dfcd3fe",
      },
      {
        label: "withdraw_unused_budget (2.0 returned to @pilot)",
        txHash: "6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a",
        url: "https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a",
      },
    ],
  },
};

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
