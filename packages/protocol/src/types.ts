export type PaymentStatus =
  | "awaiting_payment"
  | "confirming"
  | "paid"
  | "expired"
  | "in_review";

export type GrantStatus =
  | "not_ready"
  | "awaiting_approval"
  | "approval_submitted"
  | "delivery_pending"
  | "granted";

export interface UnitAmount {
  units: string;
  decimals: number;
}

export interface FrozenOrderTerms {
  registry_version: string;
  beneficiary: `0x${string}`;
  source_network:
    | "avalanche-fuji"
    | "avalanche-mainnet"
    | "ethereum-sepolia"
    | "base-sepolia";
  settlement_network: "stellar-testnet" | "stellar-mainnet";
  asset_code: "USDC";
  asset_issuer: string;
  net_due: UnitAmount;
  payout_account: string;
  invoice_tag: string;
  payment_destination: string;
  pay_by: string;
  pass_contract: `0x${string}`;
  duration_seconds: number;
}
