/**
 * Env-gated Privy embedded wallet onboarding adapter.
 *
 * Keeps the static preview safe when `VITE_PRIVY_APP_ID` is not set:
 * never fabricates wallet addresses, sessions, or signatures.
 */

export type EmbeddedLoginMethod = "email" | "google" | "passkey";

export interface PrivyOnboardingConfig {
  configured: boolean;
  appId: string | null;
  loginMethods: readonly EmbeddedLoginMethod[];
  defaultChainId: number;
  supportedChainIds: readonly number[];
  statusLabel: string;
  setupHint: string;
}

export const PQC_READINESS = {
  status: "roadmap" as const,
  badge: "PQC Roadmap · Pre-Mainnet",
  liveToday: "Ed25519 (Stellar), P-256 WebAuthn passkeys (Studio), secp256k1 (EVM)",
  planned: "Hybrid ML-DSA-65 (FIPS 204) receipt attestations + ML-KEM-768 (FIPS 203) encrypted invoice metadata",
} as const;

export function getPrivyOnboardingConfig(): PrivyOnboardingConfig {
  const rawAppId = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined)?.trim() ?? "";
  const configured = rawAppId.length > 0;

  return {
    configured,
    appId: configured ? rawAppId : null,
    loginMethods: ["email", "google", "passkey"],
    defaultChainId: 43113, // Avalanche Fuji
    supportedChainIds: [43113, 11155111, 84532], // Fuji, ETH Sepolia, Base Sepolia
    statusLabel: configured ? "Privy Ready" : "Requires VITE_PRIVY_APP_ID",
    setupHint: configured
      ? "Email, Google, or passkey creates an embedded EVM wallet on Avalanche Fuji, ETH Sepolia, or Base Sepolia."
      : "Set VITE_PRIVY_APP_ID to activate email/social embedded wallets. In this preview, use Connect EVM or browse receipts with no wallet.",
  };
}
