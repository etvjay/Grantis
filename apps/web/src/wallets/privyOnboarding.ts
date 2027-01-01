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
    statusLabel: configured ? "Privy Active" : "Not available",
    setupHint: configured
      ? "Email, Google, passkey, or external wallet connects via Privy across Base Sepolia, Avalanche Fuji, and Ethereum Sepolia."
      : "Use an EVM or Stellar browser wallet directly.",
  };
}
