import type { FeeSponsor, SponsoredSend } from "../escrow/soroban.js";
import { GRANTIS_API_URL } from "../escrow/receipts.js";
import { orderCode } from "./entry.js";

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
