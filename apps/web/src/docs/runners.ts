import {
  createCrossChainEscrowClient,
  createEscrowClient,
  getSignedReceipt,
  receiptMatchesOrder,
  verifyEscrowReceipt,
} from "@grantis-stellar/sdk/escrow";
import { ORDERS } from "../landing/content";

const keyOf = (path: string) => path.replace(/^\/r\/x?esc_/, "");

/** Examples a reader can run on the page. They only read public data, so they need no wallet. */
export const RUNNERS: Readonly<Record<string, () => Promise<unknown>>> = {
  order: () => createEscrowClient().getOrder(keyOf(ORDERS.approved.receipt)),
  pass: async () => {
    const escrow = createEscrowClient();
    const order = await escrow.getOrder(keyOf(ORDERS.approved.receipt));
    return escrow.getPass(order!.beneficiary);
  },
  crossChainOrder: () => createCrossChainEscrowClient().getOrder(keyOf(ORDERS.crossChain.receipt)),
  signedReceipt: async () => {
    const key = keyOf(ORDERS.approved.receipt);
    const [receipt, order] = await Promise.all([getSignedReceipt(`esc_${key}`), createEscrowClient().getOrder(key)]);
    if (!receipt || !order) throw new Error("No receipt for this order.");
    return { ...verifyEscrowReceipt(receipt), matchesStellar: receiptMatchesOrder(receipt, order) };
  },
  crossChainRefund: async () => {
    const escrow = createCrossChainEscrowClient();
    return escrow.getRefund("base-sepolia", ORDERS.crossChain.refundTx);
  },
};

/** Prints a result the way it would look in code, big numbers included. */
export function show(value: unknown): string {
  const text = JSON.stringify(value, (_, v) => (typeof v === "bigint" ? `${v}n` : v), 2) ?? "undefined";
  return text.replace(/"(\d+n)"/g, "$1").replace(/"([A-Za-z_]\w*)":/g, "$1:");
}
