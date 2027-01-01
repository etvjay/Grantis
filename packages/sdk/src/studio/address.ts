import type { Hex, SourceChain } from "../escrow/circle.js";

/** GrantisStudio on Stellar testnet. It has no admin and can't be changed. */
export const STUDIO_CONTRACT_ID = "CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ";

/**
 * The one before it. Orders made there are still good: they can be read, refunded and proved, but
 * nothing new is sold on it.
 */
export const PREVIOUS_STUDIO_CONTRACT_ID = "CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO";

/**
 * GrantisTill on each chain: takes a payment its buyer signed for, and sends it to the studio
 * contract with the buyer's address attached. The studio contract only believes these three.
 */
export const TILLS: Readonly<Record<SourceChain, Hex>> = {
  "avalanche-fuji": "0x98a14b0841AE24546b36E42F95242Ee2b92622d2",
  "base-sepolia": "0xBdadE92cDbE194E638Dfb9271603AaaA75C1aE0E",
  "ethereum-sepolia": "0x71E0B792C3b64C63cF10856aC14AFeFaDf2A831A",
};
