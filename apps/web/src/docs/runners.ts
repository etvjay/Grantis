import {
  createCrossChainEscrowClient,
  createEscrowClient,
  getSignedReceipt,
  receiptMatchesOrder,
  verifyEscrowReceipt,
  verifyReceiptOnStellar,
} from "@grantis-stellar/sdk/escrow";
import { createStudioClient, orderNumber } from "@grantis-stellar/sdk/studio";

/** Real orders on the plain escrow contracts, which the docs' examples read. */
const APPROVED = "0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e";
const FROM_BASE = "af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a";
const FROM_BASE_REFUND = "de5dc6b949526f834bcbf8ae2f8b46b96c4a7cac0c573d89dbfab817b490d342";

/** Examples a reader can run on the page. They only read public data, so they need no wallet. */
export const RUNNERS: Readonly<Record<string, () => Promise<unknown>>> = {
  findStudio: () => createStudioClient().findStudio("northstar"),
  studioOrder: () => createStudioClient().getOrder(orderNumber("9NQF-ZNRD")!),
  access: () =>
    createStudioClient().getAccess(237620547, "GACYLPIRQ7VVOUV6KUEGIQVTOPYHASNFHOUXL267ZQJLIE6UFYSAZH5B"),
  order: () => createEscrowClient().getOrder(APPROVED),
  pass: async () => {
    const escrow = createEscrowClient();
    const order = await escrow.getOrder(APPROVED);
    return escrow.getPass(order!.beneficiary);
  },
  crossChainOrder: () => createCrossChainEscrowClient().getOrder(FROM_BASE),
  signedReceipt: async () => {
    const [receipt, order] = await Promise.all([getSignedReceipt(`esc_${APPROVED}`), createEscrowClient().getOrder(APPROVED)]);
    if (!receipt || !order) throw new Error("No receipt for this order.");
    return { ...verifyEscrowReceipt(receipt), matchesStellar: receiptMatchesOrder(receipt, order) };
  },
  receiptOnStellar: async () => {
    const receipt = await getSignedReceipt("order_9NQFZNRD");
    if (!receipt) throw new Error("No receipt for this order.");
    return verifyReceiptOnStellar(receipt);
  },
  crossChainRefund: async () => {
    const escrow = createCrossChainEscrowClient();
    return escrow.getRefund("base-sepolia", FROM_BASE_REFUND);
  },
};

/** Prints a result the way it would look in code, big numbers included. */
export function show(value: unknown): string {
  const text = JSON.stringify(value, (_, v) => (typeof v === "bigint" ? `${v}n` : v), 2) ?? "undefined";
  return text.replace(/"(\d+n)"/g, "$1").replace(/"([A-Za-z_]\w*)":/g, "$1:");
}
