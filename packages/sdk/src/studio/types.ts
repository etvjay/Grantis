import type { SourceChain, SourceChainInfo } from "../escrow/circle.js";

/** A wallet that can hold a pass. */
export interface Wallet {
  kind: "stellar" | "evm";
  address: string;
}

export interface Studio {
  address: string;
  /** The name after the @. */
  handle: string;
  title: string;
  about: string;
  since: number;
}

/** What a studio fills in to create or change a pass. */
export interface PassTerms {
  title: string;
  about: string;
  /** What the buyer gets, one line each. */
  includes: string[];
  /** In USDC, such as "10" or "0" for free. */
  price: string;
  /** From 1 to 90. */
  days: number;
  /** Times it opens the door. 0 means as often as they like. */
  visits: number;
  /** Most people at once. 0 means no limit. */
  places: number;
  /** It only goes ahead if this many join by `joinBy`. 0 means it goes ahead anyway. */
  minPeople: number;
  /** Unix seconds, or 0 for no last day. */
  joinBy: number;
  /** Unix seconds, or 0 to start as soon as the studio says yes. */
  startsAt: number;
  /** Team members who get part of each sale. `percent` of the full price, such as 30. */
  shares: { to: string; percent: number }[];
}

/** Money a sponsor set aside to cover part of a pass. */
export interface Sponsorship {
  sponsor: string;
  /** What each place gets, in seven-decimal units. */
  each: bigint;
  left: bigint;
  reserved: bigint;
  /** Places paid for so far. */
  helped: number;
}

export interface StudioPass {
  id: number;
  studio: string;
  /** Version on sale. Pass it to `buy`, so the deal can't change under the buyer. */
  version: number;
  onSale: boolean;
  taken: number;
  mostTaken: number;
  terms: PassTerms;
  sponsorship: Sponsorship | null;
}

export type OrderState = "held" | "approved" | "refunded";

export type RefundReason =
  | "declined"
  | "expired"
  | "too-few-people"
  | "unreadable"
  | "terms-changed"
  | "sold-out"
  | "not-on-sale"
  | "underpaid"
  | "cancelled";

export interface StudioOrder {
  /** The studio contract it lives on. */
  contract: string;
  id: number;
  passId: number;
  /** The version of the pass this was bought under, and what it said. */
  version: number;
  terms: PassTerms | null;
  studio: string;
  /** Wallet that paid. Any refund goes here. */
  payer: Wallet & { chain: SourceChainInfo | null; chainKey: SourceChain | null };
  /** Wallet that has the pass. */
  holder: Wallet;
  /** Seven-decimal units: 10 USDC is 100000000n. */
  paid: bigint;
  sponsored: bigint;
  /** `paid` is false until the approval, and after it only if their wallet couldn't take USDC. */
  cuts: { to: string; amount: bigint; paid: boolean }[];
  status: OrderState;
  reason: RefundReason | null;
  /** The studio handed this out without a payment. */
  given: boolean;
  openedAt: number;
  answerBy: number;
  closedAt: number;
  closedBy: string | null;
  beginsAt: number;
  expiresAt: number;
  visited: number;
  lastVisit: number;
}

export interface TeamMember {
  address: string;
  studio: string;
  name: string;
  role: string;
  /** Orders they may approve for the studio in a day. 0 means none. */
  approvalsPerDay: number;
  checksIn: boolean;
  active: boolean;
  since: number;
}

/** A buyer's ID. */
export interface Person {
  address: string;
  /** Empty if they'd rather not have a name. */
  handle: string;
  /** Public half of the key on the device that shows their entry codes. */
  entryKey: string;
  wallets: Wallet[];
  since: number;
}

/** Everything a studio's dashboard shows. */
export interface StudioBook {
  studio: Studio | null;
  passes: StudioPass[];
  /** Newest first. */
  orders: StudioOrder[];
  team: TeamMember[];
  /** Names of the people behind the orders' wallets, by wallet address. */
  names: Record<string, string>;
  /** Older orders that weren't loaded. */
  olderOrders: number;
}

/** Everything a buyer's side shows, across all their wallets. */
export interface BuyerBook {
  person: Person | null;
  /** The ID this wallet belongs to, when that isn't itself. */
  linkedTo: string | null;
  /** An ID asking this wallet to join it. */
  invitedBy: string | null;
  orders: StudioOrder[];
  /** The passes those orders were for, as they are now. */
  passes: Record<number, StudioPass>;
  studios: Record<string, Studio>;
  /** Places this person works. */
  work: TeamMember[];
  /** Orders that paid this person a cut. */
  earnings: StudioOrder[];
  /** Passes this person sponsors. */
  sponsoring: StudioPass[];
}
