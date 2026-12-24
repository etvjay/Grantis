export interface SupportedRoute {
  id: string;
  sourceChain: string;
  sourceDomain?: number;
  destinationChain: string;
  destinationDomain?: number;
  asset: string;
  action: "grant_30d_pass" | "outbound_usdc_payout";
  status: "live_testnet" | "unsupported";
  bridge: "circle_cctp_v2" | "axelar_gmp";
  minFinalityThreshold?: number;
  expectedFeeNote: string;
  recoveryOwner: string;
  notes: string;
}

export const SUPPORT_MATRIX: readonly SupportedRoute[] = [
  {
    id: "fuji-to-stellar-usdc-pass-30d",
    sourceChain: "avalanche-fuji",
    sourceDomain: 1,
    destinationChain: "stellar-testnet",
    destinationDomain: 27,
    asset: "USDC",
    action: "grant_30d_pass",
    status: "live_testnet",
    bridge: "circle_cctp_v2",
    minFinalityThreshold: 2000,
    expectedFeeNote: "Circle Iris sandbox minimumFee=0; Axelar GMP gas ~5 XLM on grant dispatch",
    recoveryOwner: "merchant_operator",
    notes: "Inbound settlement via CctpForwarder M-address; fulfillment via Axelar GMP after explicit approval.",
  },
  {
    id: "stellar-to-fuji-usdc-payout",
    sourceChain: "stellar-testnet",
    sourceDomain: 27,
    destinationChain: "avalanche-fuji",
    destinationDomain: 1,
    asset: "USDC",
    action: "outbound_usdc_payout",
    status: "live_testnet",
    bridge: "circle_cctp_v2",
    minFinalityThreshold: 2000,
    expectedFeeNote: "Circle Iris sandbox minimumFee=0; converts 7-decimal Stellar USDC to 6-decimal Fuji USDC",
    recoveryOwner: "merchant_operator",
    notes: "Direct TokenMessengerMinter.deposit_for_burn; mint only (not a pass grant).",
  },
];

export function isSupportedOrderRoute(params: {
  sourceChain: string;
  destinationChain: string;
  asset: string;
  action: string;
}): SupportedRoute | null {
  const src = params.sourceChain.trim().toLowerCase();
  const dst = params.destinationChain.trim().toLowerCase();
  const asset = params.asset.trim().toUpperCase();
  const action = params.action.trim().toLowerCase();
  return (
    SUPPORT_MATRIX.find(
      (r) =>
        r.status === "live_testnet" &&
        r.sourceChain === src &&
        r.destinationChain === dst &&
        r.asset === asset &&
        r.action === action
    ) ?? null
  );
}
