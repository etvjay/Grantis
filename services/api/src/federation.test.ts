import assert from "node:assert/strict";
import test from "node:test";
import { buildStellarToml, resolveFederationName } from "./federation.js";

test("SEP-2 federation resolves @studio handle and ignores unknown handles", () => {
  const registry = {
    "@studio": {
      payoutAccountG: "GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR",
      routerContractId: "CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD",
    },
  };

  const hit = resolveFederationName("@studio*example.com", registry);
  assert.ok(hit);
  assert.equal(hit.accountId, registry["@studio"].payoutAccountG);
  assert.equal(hit.stellarAddress, "@studio*example.com");

  const miss = resolveFederationName("@unknown*example.com", registry);
  assert.equal(miss, null);

  const toml = buildStellarToml({
    federationServerUrl: "https://example.com/federation",
    networkPassphrase: "Test SDF Network ; September 2015",
    merchantHandle: "@studio",
    payoutAccountG: registry["@studio"].payoutAccountG,
    routerContractId: registry["@studio"].routerContractId,
  });
  assert.ok(toml.includes('FEDERATION_SERVER="https://example.com/federation"'));
  assert.ok(toml.includes('name="@studio"'));
});
