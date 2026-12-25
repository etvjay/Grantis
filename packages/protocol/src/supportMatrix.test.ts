import assert from "node:assert/strict";
import test from "node:test";
import {
  SUPPORT_MATRIX,
  getRouteBySourceChain,
  isSupportedOrderRoute,
  listPlannedRoutes,
} from "./supportMatrix.js";

test("support matrix accepts live testnet routes and gates planned routes until live proof", () => {
  assert.equal(SUPPORT_MATRIX.length, 4);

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

  // Base Sepolia & Ethereum Sepolia are configured (domains 6 and 0 -> 27)
  // but strictly gated off until a real live test payment unlocks the Fuji pass.
  const planned = listPlannedRoutes();
  assert.equal(planned.length, 2);

  const base = getRouteBySourceChain("base-sepolia");
  assert.ok(base);
  assert.equal(base.sourceDomain, 6);
  assert.equal(base.sourceChainId, 84532);
  assert.equal(base.canonicalPassChain, "avalanche-fuji");
  assert.equal(base.status, "awaiting_live_test");

  const eth = getRouteBySourceChain("ethereum-sepolia");
  assert.ok(eth);
  assert.equal(eth.sourceDomain, 0);
  assert.equal(eth.sourceChainId, 11155111);
  assert.equal(eth.canonicalPassChain, "avalanche-fuji");
  assert.equal(eth.status, "awaiting_live_test");

  assert.equal(
    isSupportedOrderRoute({
      sourceChain: "base-sepolia",
      destinationChain: "stellar-testnet",
      asset: "USDC",
      action: "grant_30d_pass",
    }),
    null
  );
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
