import type { FeeSponsor, SponsoredSend } from "../escrow/soroban.js";
import { GRANTIS_API_URL } from "../escrow/receipts.js";
import type { Hex, SourceChain } from "../escrow/circle.js";
import { orderCode } from "./entry.js";
import type { SignedPayment } from "./till.js";

/** What a buyer does on Stellar. Grantis offers to pay the network fee for these on testnet. */
export const SPONSORED_METHODS: ReadonlySet<string> = new Set([
  "buy",
  "save_person",
  "set_entry_key",
  "link_evm",
  "invite_wallet",
  "accept_invite",
  "unlink",
]);

interface ApiOptions {
  apiUrl?: string;
  fetch?: typeof fetch;
}

async function post(path: string, body: unknown, { apiUrl = GRANTIS_API_URL, fetch: request = fetch }: ApiOptions) {
  const response = await request(`${apiUrl.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  return { ok: response.ok, body: (await response.json()) as Record<string, unknown> };
}

/**
 * Lets Grantis pay the network fee, so a buyer needs USDC and nothing else. The buyer still signs
 * their own payment, which makes them the payer on record and the one any refund goes to. If
 * Grantis can't pay, the buyer's wallet does.
 */
export function grantisPaysFees(options: ApiOptions = {}): FeeSponsor {
  return async (method, signedXdr) => {
    if (!SPONSORED_METHODS.has(method)) return null;
    const { ok, body } = await post("/v1/gasless/stellar", { transaction: signedXdr }, options);
    return ok ? (body as unknown as SponsoredSend) : null;
  };
}

export type RefundDrop =
  /** Circle hasn't signed the transfer yet. Ask again in a few seconds. */
  | { state: "waiting" }
  /** On its way to the buyer's wallet. */
  | { state: "sent"; txHash: string }
  | { state: "delivered" }
  /** Grantis can't send this one. Anyone can, with `getRefund`. */
  | { state: "unavailable" };

/**
 * Asks Grantis to finish a refund on the chain it was paid from, and to pay the gas there. The
 * money can only land in the wallet that paid: that address is written into the transfer by the
 * contract, and signed by Circle.
 */
export async function deliverRefund(orderId: number, options: ApiOptions = {}): Promise<RefundDrop> {
  const { ok, body } = await post("/v1/gasless/refund", { order: orderCode(orderId) }, options);
  return ok ? (body as unknown as RefundDrop) : { state: "unavailable" };
}

export type SentPayment =
  /** On its way. Follow it like any payment from that chain. */
  | { state: "sent"; txHash: string }
  /** Grantis won't pay for this one, and hasn't sent it. Nothing left the wallet. */
  | { state: "refused"; why: string };

/**
 * Has Grantis send a payment its buyer signed, and pay the gas. If this throws, the payment may or
 * may not have gone, so send the very same one again. It can only ever be taken once.
 */
export async function paySigned(payment: SignedPayment, signature: Hex, options: ApiOptions = {}): Promise<SentPayment> {
  const answer = await post("/v1/gasless/pay", { payment, signature }, options).catch(() => null);
  if (answer?.ok) return answer.body as unknown as SentPayment;
  if (answer?.body.sent === false) return { state: "refused", why: String(answer.body.error) };
  throw new Error("We couldn't tell whether that went through. Try again, and you won't be charged twice.");
}

export type OpenedOrder =
  /** Circle hasn't signed the payment yet. Ask again in a few seconds. */
  | { state: "waiting" }
  | { state: "opened"; order: string }
  /** Grantis can't bring this one in. Anyone can, with `open`. */
  | { state: "unavailable" };

/** Asks Grantis to bring a payment from another chain into its order on Stellar. */
export async function openPaid(chain: SourceChain, payTxHash: string, options: ApiOptions = {}): Promise<OpenedOrder> {
  const { ok, body } = await post("/v1/gasless/open", { chain, txHash: payTxHash }, options);
  return ok ? (body as unknown as OpenedOrder) : { state: "unavailable" };
}
