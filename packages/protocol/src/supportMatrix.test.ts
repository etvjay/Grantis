import assert from "node:assert/strict";
import test from "node:test";
import { SUPPORT_MATRIX, isSupportedOrderRoute } from "./supportMatrix.js";

test("support matrix accepts live testnet routes and rejects unsupported combinations", () => {
  assert.equal(SUPPORT_MATRIX.length, 2);

  const inbound = isSupportedOrderRoute({
    sourceChain: "avalanche-fuji",
    destinationChain: "stellar-testnet",
    asset: "USDC",
    action: "grant_30d_pass",
  });
  assert.ok(inbound);
  assert.equal(inbound.sourceDomain, 1);
  assert.equal(inbound.destinationDomain, 27);

  const outbound = isSupportedOrderRoute({
    sourceChain: "stellar-testnet",
    destinationChain: "avalanche-fuji",
    asset: "USDC",
    action: "outbound_usdc_payout",
  });
  assert.ok(outbound);

  // Unsupported asset / chain / action must be rejected before funds move
  assert.equal(
    isSupportedOrderRoute({
      sourceChain: "ethereum-sepolia",
      destinationChain: "stellar-testnet",
      asset: "USDC",
      action: "grant_30d_pass",
    }),
    null
  );
  assert.equal(
    isSupportedOrderRoute({
      sourceChain: "avalanche-fuji",
      destinationChain: "stellar-testnet",
      asset: "ETH",
      action: "grant_30d_pass",
    }),
    null
  );
  assert.equal(
    isSupportedOrderRoute({
      sourceChain: "stellar-testnet",
      destinationChain: "avalanche-fuji",
      asset: "USDC",
      action: "grant_30d_pass",
    }),
    null
  );
});
