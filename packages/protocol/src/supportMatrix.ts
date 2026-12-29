export interface SupportedRoute {
  id: string;
  sourceChain: string;
  sourceChainId?: number;
  sourceDomain?: number;
  destinationChain: string;
  destinationDomain?: number;
  canonicalPassChain?: string;
  asset: string;
  usdcAddress?: string;
  tokenMessengerV2?: string;
  action: "grant_30d_pass" | "outbound_usdc_payout";
  status: "live_testnet" | "awaiting_live_test" | "unsupported";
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
    sourceChainId: 43113,
    sourceDomain: 1,
    destinationChain: "stellar-testnet",
    destinationDomain: 27,
    canonicalPassChain: "avalanche-fuji",
    asset: "USDC",
    usdcAddress: "0x5425890298aed601595a70AB815c96711a31Bc65",
    tokenMessengerV2: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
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
  {
    id: "base-sepolia-to-stellar-usdc-pass-30d",
    sourceChain: "base-sepolia",
    sourceChainId: 84532,
    sourceDomain: 6,
    destinationChain: "stellar-testnet",
    destinationDomain: 27,
    canonicalPassChain: "avalanche-fuji",
    asset: "USDC",
    usdcAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    tokenMessengerV2: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
    action: "grant_30d_pass",
    status: "live_testnet",
    bridge: "circle_cctp_v2",
    minFinalityThreshold: 2000,
    expectedFeeNote: "Circle Iris sandbox minimumFee=0; canonical pass stays on Avalanche Fuji via Axelar GMP",
    recoveryOwner: "merchant_operator",
    notes: "Live proved: Base Sepolia burn -> Stellar CctpForwarder (7333aebb...04b2) -> v2 Axelar GMP (5ce327f4...2335) -> Fuji v2 pass +30d.",
  },
  {
    id: "ethereum-sepolia-to-stellar-usdc-pass-30d",
    sourceChain: "ethereum-sepolia",
    sourceChainId: 11155111,
    sourceDomain: 0,
    destinationChain: "stellar-testnet",
    destinationDomain: 27,
    canonicalPassChain: "avalanche-fuji",
    asset: "USDC",
    usdcAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    tokenMessengerV2: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
    action: "grant_30d_pass",
    status: "live_testnet",
    bridge: "circle_cctp_v2",
    minFinalityThreshold: 2000,
    expectedFeeNote: "Circle Iris sandbox minimumFee=0; canonical pass stays on Avalanche Fuji via Axelar GMP",
    recoveryOwner: "merchant_operator",
    notes: "Live proved: ETH Sepolia burn -> Stellar CctpForwarder (85c5b537...b37e) -> v2 Axelar GMP (207cac90...7b00) -> Fuji v2 pass +30d.",
  },
];

export function listPlannedRoutes(): SupportedRoute[] {
  return SUPPORT_MATRIX.filter((r) => r.status === "awaiting_live_test");
}

export function getRouteBySourceChain(sourceChain: string): SupportedRoute | null {
  const src = sourceChain.trim().toLowerCase();
  return SUPPORT_MATRIX.find((r) => r.sourceChain === src && r.action === "grant_30d_pass") ?? null;
}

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
