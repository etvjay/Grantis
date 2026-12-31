/** Stellar Testnet USDC token contract (SAC), from config/networks/testnet.json. */
export const STELLAR_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const TEN_USDC = 100_000_000n; // 7 decimals on Stellar
export const DEFAULT_STUDIO_STELLAR_ADDRESS =
  "GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW";
export const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

export function resolveStudioStellarAddress(rawEnvValue: string | undefined): {
  address: string | null;
  reason: string | null;
  isDefault: boolean;
} {
  const raw = (rawEnvValue ?? "").trim();
  if (!raw) {
    return {
      address: DEFAULT_STUDIO_STELLAR_ADDRESS,
      reason: null,
      isDefault: true,
    };
  }
  if (!STELLAR_ADDRESS_RE.test(raw)) {
    return {
      address: null,
      reason:
        "Stellar checkout is disabled: VITE_STUDIO_STELLAR_ADDRESS is not a valid Stellar G-account address.",
      isDefault: false,
    };
  }
  return { address: raw, reason: null, isDefault: false };
}

export interface ValidatableEscrowOrder {
  studio: string;
  token: string;
  amountUnits: bigint;
}

/** "test" is a real, fully paid order addressed to a wallet other than the official @studio. */
export type EscrowOrderValidation = "valid" | "test" | "unconfigured" | "invalid";

export function isPaidInFull(order: Pick<ValidatableEscrowOrder, "token" | "amountUnits">): boolean {
  return order.token === STELLAR_USDC_SAC && order.amountUnits === TEN_USDC;
}

export function validateStudioEscrowOrder(
  order: ValidatableEscrowOrder,
  expectedStudio: string | null,
): EscrowOrderValidation {
  const studio = expectedStudio?.trim() ?? "";
  if (!studio) return "unconfigured";
  if (!isPaidInFull(order)) return "invalid";
  return order.studio === studio ? "valid" : "test";
}

export function isValidStudioEscrowOrder(
  order: ValidatableEscrowOrder,
  expectedStudio: string | null,
): boolean {
  return validateStudioEscrowOrder(order, expectedStudio) === "valid";
}

const WALLET_CANCEL_PHRASES = [
  "user rejected",
  "user declined",
  "user cancelled",
  "user canceled",
  "user denied",
  "declined to sign",
  "declined access",
  "access was declined",
  "cancelled by user",
  "canceled by user",
  "rejected by user",
  "denied by user",
  "request cancelled",
  "request canceled",
  "signing cancelled",
  "signing canceled",
  "signature cancelled",
  "signature canceled",
  "transaction cancelled",
  "transaction canceled",
  "closed the modal",
  "closed by user",
] as const;

export function isWalletCancellationError(err: unknown): boolean {
  if (err && typeof err === "object" && "code" in err && (err as { code?: unknown }).code === 4001) {
    return true;
  }
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const msg = raw.toLowerCase();
  return WALLET_CANCEL_PHRASES.some((phrase) => msg.includes(phrase));
}

export function formatStellarEscrowError(
  err: unknown,
  mode: "payment" | "action" = "payment",
): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const msg = raw.toLowerCase();

  // The SDK says which contract refused and why, in plain words.
  if (err instanceof Error && err.name === "EscrowContractError") return err.message;

  if (isWalletCancellationError(err)) {
    return mode === "payment"
      ? "You cancelled the payment. Nothing was sent."
      : "You cancelled the transaction in your wallet.";
  }

  if (
    msg.includes("account not found") ||
    msg.includes("tx_no_account") ||
    msg.includes("tx_insufficient_balance") ||
    msg.includes("tx_insufficient_fee") ||
    msg.includes("minimum balance") ||
    msg.includes("not funded") ||
    (msg.includes("404") && msg.includes("account"))
  ) {
    return "This wallet needs test XLM first.";
  }

  if (
    msg.includes("trustline") ||
    (err instanceof Error && err.name === "UsdcError") ||
    msg.includes("no_trust") ||
    msg.includes("no trust") ||
    msg.includes("underfunded") ||
    msg.includes("op_underfunded") ||
    msg.includes("op_no_trust") ||
    msg.includes("balance is not sufficient") ||
    msg.includes("insufficient balance") ||
    msg.includes("not within the allowed range") ||
    msg.includes("error(contract, #10)") ||
    msg.includes("error(contract, #13)")
  ) {
    return "Add USDC to this wallet and get 10 test USDC first.";
  }

  return raw.trim() || "Transaction failed.";
}

export function formatCardAmountUsdc(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "0";
  if (!/^\d+\.\d+$/.test(trimmed)) return trimmed;
  return trimmed.replace(/\.?0+$/, "") || "0";
}
