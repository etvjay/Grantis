import {
  TESTNET_USDC_CONTRACT_ID,
  createCrossChainEscrowClient,
  createEscrowClient,
  receiptFacts,
  type EscrowReceiptFacts,
} from "@grantis-stellar/sdk/escrow";
import { PREVIOUS_STUDIO_CONTRACT_ID, createStudioClient, orderNumber } from "@grantis-stellar/sdk/studio";

/** Reads one order from its contract. Null means there is no such order. */
export type ReadEscrowOrder = (
  kind: "esc" | "xesc" | "order",
  orderKey: string,
) => Promise<EscrowReceiptFacts | null>;

const stellar = createEscrowClient();
const crossChain = createCrossChainEscrowClient();
const studio = createStudioClient();
/** Receipts for orders made before the contract was replaced stay good. */
const earlier = createStudioClient({ contractId: PREVIOUS_STUDIO_CONTRACT_ID });

export const readEscrowOrderFromStellar: ReadEscrowOrder = async (kind, orderKey) => {
  const order = await (kind === "order"
    ? studio.getOrder(orderNumber(orderKey) ?? 0).then((order) => order ?? earlier.getOrder(orderNumber(orderKey) ?? 0))
    : (kind === "esc" ? stellar : crossChain).getOrder(orderKey));
  return order && receiptFacts(order);
};

export type ReceiptRequest =
  | { status: 200; facts: EscrowReceiptFacts }
  | { status: 400 | 404 | 422 | 503; error: string };

/** Decides whether there is something to sign. Anything we can't read, we don't sign. */
export async function factsToSign(
  receiptId: string,
  read: ReadEscrowOrder = readEscrowOrderFromStellar,
): Promise<ReceiptRequest> {
  const match = /^(x?esc)_([0-9a-f]{64})$/.exec(receiptId) ?? /^(order)_([0-9A-HJKMNP-TV-Z]{8})$/.exec(receiptId);
  if (!match) return { status: 400, error: "invalid_receipt_id" };
  let facts: EscrowReceiptFacts | null;
  try {
    facts = await read(match[1] as "esc" | "xesc" | "order", match[2]);
  } catch {
    return { status: 503, error: "stellar_unavailable" };
  }
  if (!facts) return { status: 404, error: "order_not_found" };
  // The Stellar escrow accepts any token. Signing "10" of a made-up one would look like 10 USDC.
  if (facts.token !== TESTNET_USDC_CONTRACT_ID) return { status: 422, error: "not_a_usdc_order" };
  return { status: 200, facts };
}
