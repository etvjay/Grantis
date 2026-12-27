/**
 * Env-gated Privy embedded wallet onboarding adapter (@privy-io/react-auth@3.54.0).
 */

export type EmbeddedLoginMethod = "email" | "google" | "passkey" | "wallet";

export interface PrivyOnboardingConfig {
  configured: boolean;
  appId: string | null;
  clientId: string | null;
  loginMethods: readonly EmbeddedLoginMethod[];
  defaultChainId: number;
  supportedChainIds: readonly number[];
  statusLabel: string;
  setupHint: string;
}

export const PQC_READINESS = {
  status: "hybrid_enforced" as const,
  badge: "Hybrid PQC · Live on Testnet",
  liveToday:
    "Ed25519 + ML-DSA-65 (FIPS 204) receipt attestations and ML-KEM-768 (FIPS 203) + AES-256-GCM invoice metadata via @noble/post-quantum@0.8.1.",
  stellarProtocol30:
    "Stellar Protocol 30 native Soroban ML-DSA-65 verifier GrantisPqAttestor is live on Testnet (CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB).",
} as const;

export function getPrivyOnboardingConfig(): PrivyOnboardingConfig {
  const rawAppId = import.meta.env.VITE_PRIVY_APP_ID?.trim() ?? "";
  const rawClientId = import.meta.env.VITE_PRIVY_CLIENT_ID?.trim() ?? "";
  const configured = rawAppId.length > 0;

  return {
    configured,
    appId: configured ? rawAppId : null,
    clientId: rawClientId.length > 0 ? rawClientId : null,
    loginMethods: ["email", "google", "passkey", "wallet"],
    defaultChainId: 84532,
    supportedChainIds: [84532, 43113, 11155111],
    statusLabel: configured ? "Privy Active" : "Requires VITE_PRIVY_APP_ID",
    setupHint: configured
      ? "Email, Google, passkey, or external wallet connects via Privy across Base Sepolia, Avalanche Fuji, and Ethereum Sepolia."
      : "Set VITE_PRIVY_APP_ID (and optional VITE_PRIVY_CLIENT_ID) to activate real Privy embedded wallets.",
  };
}
