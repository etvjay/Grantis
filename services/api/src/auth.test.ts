import assert from "node:assert/strict";
import test from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import {
  SiweAuthService,
  generateReceiptToken,
  hashReceiptToken,
  verifyReceiptToken,
} from "./auth.js";

test("receipt token generation, hashing, and constant-time verification", () => {
  const tok = generateReceiptToken();
  assert.ok(tok.startsWith("ptg_"));
  const hash = hashReceiptToken(tok);
  assert.equal(verifyReceiptToken(tok, hash), true);
  assert.equal(verifyReceiptToken("ptg_wrong", hash), false);
});

test("SIWE challenge verifies real signature and prevents nonce replay", async () => {
  const account = privateKeyToAccount(
    "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  );
  const siwe = new SiweAuthService();
  const ch = siwe.issueChallenge({
    domain: "localhost:4000",
    uri: "http://localhost:4000",
    wallet: account.address,
    chainId: 43113,
  });

  const sig = await account.signMessage({ message: ch.message });
  const ok = await siwe.verifyChallenge({ nonce: ch.nonce, signature: sig });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.wallet, account.address.toLowerCase());
  }

  // Replaying the same nonce must fail
  const replay = await siwe.verifyChallenge({ nonce: ch.nonce, signature: sig });
  assert.equal(replay.ok, false);
  if (!replay.ok) {
    assert.equal(replay.error, "nonce_already_used");
  }
});
