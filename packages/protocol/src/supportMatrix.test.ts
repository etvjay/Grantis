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

  // Base Sepolia & Ethereum Sepolia (domains 6 and 0 -> 27) are now live_testnet
  // after real burns settled on Stellar and unlocked the canonical Fuji v2 pass (+60d combined).
  const planned = listPlannedRoutes();
  assert.equal(planned.length, 0);

  const base = getRouteBySourceChain("base-sepolia");
  assert.ok(base);
  assert.equal(base.sourceDomain, 6);
  assert.equal(base.sourceChainId, 84532);
  assert.equal(base.canonicalPassChain, "avalanche-fuji");
  assert.equal(base.status, "live_testnet");

  const eth = getRouteBySourceChain("ethereum-sepolia");
  assert.ok(eth);
  assert.equal(eth.sourceDomain, 0);
  assert.equal(eth.sourceChainId, 11155111);
  assert.equal(eth.canonicalPassChain, "avalanche-fuji");
  assert.equal(eth.status, "live_testnet");

  assert.ok(
    isSupportedOrderRoute({
      sourceChain: "base-sepolia",
      destinationChain: "stellar-testnet",
      asset: "USDC",
      action: "grant_30d_pass",
    })
  );
  assert.ok(
    isSupportedOrderRoute({
      sourceChain: "ethereum-sepolia",
      destinationChain: "stellar-testnet",
      asset: "USDC",
      action: "grant_30d_pass",
    })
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

test("every EVM route has real contract addresses", () => {
  for (const route of SUPPORT_MATRIX) {
    for (const address of [route.usdcAddress, route.tokenMessengerV2]) {
      if (address !== undefined) assert.match(address, /^0x[0-9a-fA-F]{40}$/, route.id);
    }
  }
});
