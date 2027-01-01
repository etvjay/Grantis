import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_STUDIO_STELLAR_ADDRESS,
  STELLAR_USDC_SAC,
  TEN_USDC,
  formatCardAmountUsdc,
  formatStellarEscrowError,
  isValidStudioEscrowOrder,
  isWalletCancellationError,
  resolveStudioStellarAddress,
  validateStudioEscrowOrder,
} from "../src/state/escrowRules.ts";

const STUDIO = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const OTHER_STUDIO = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBJ2A";
const OTHER_TOKEN = "CDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDT3B";

test("validateStudioEscrowOrder accepts only exact studio, USDC SAC, and 10 USDC", () => {
  const valid = {
    studio: STUDIO,
    token: STELLAR_USDC_SAC,
    amountUnits: TEN_USDC,
  };
  assert.equal(validateStudioEscrowOrder(valid, STUDIO), "valid");
  assert.equal(isValidStudioEscrowOrder(valid, STUDIO), true);

  assert.equal(
    validateStudioEscrowOrder({ ...valid, studio: OTHER_STUDIO }, STUDIO),
    "test",
    "a paid order for another wallet is a test order, never an official one",
  );
  assert.equal(
    isValidStudioEscrowOrder({ ...valid, studio: OTHER_STUDIO }, STUDIO),
    false,
  );

  assert.equal(
    validateStudioEscrowOrder({ ...valid, token: OTHER_TOKEN }, STUDIO),
    "invalid",
  );
  assert.equal(
    isValidStudioEscrowOrder({ ...valid, token: OTHER_TOKEN }, STUDIO),
    false,
  );

  for (const badAmount of [0n, 1n, TEN_USDC - 1n, TEN_USDC + 1n]) {
    assert.equal(
      validateStudioEscrowOrder({ ...valid, amountUnits: badAmount }, STUDIO),
      "invalid",
      `expected invalid for amount ${badAmount}`,
    );
    assert.equal(
      isValidStudioEscrowOrder({ ...valid, amountUnits: badAmount }, STUDIO),
      false,
    );
  }
});

test("another seller can charge any amount of real USDC", () => {
  const order = { studio: OTHER_STUDIO, token: STELLAR_USDC_SAC, amountUnits: 30_000_000n };
  assert.equal(validateStudioEscrowOrder(order, STUDIO), "test");
  assert.equal(validateStudioEscrowOrder({ ...order, amountUnits: 0n }, STUDIO), "invalid");
  assert.equal(validateStudioEscrowOrder({ ...order, token: OTHER_TOKEN }, STUDIO), "invalid");
});

test("validateStudioEscrowOrder returns unconfigured when studio address is missing", () => {
  const valid = {
    studio: STUDIO,
    token: STELLAR_USDC_SAC,
    amountUnits: TEN_USDC,
  };
  for (const missing of [null, "", "   "]) {
    assert.equal(validateStudioEscrowOrder(valid, missing), "unconfigured");
    assert.equal(isValidStudioEscrowOrder(valid, missing), false);
  }
});

test("formatStellarEscrowError never treats Stellar/network rejections as user cancellation", () => {
  const nonCancelErrors = [
    new Error("Stellar rejected the transaction."),
    new Error("Transaction rejected by network"),
    new Error("Order declined"),
    new Error("Transaction abc123 did not succeed (FAILED)."),
  ];

  for (const err of nonCancelErrors) {
    assert.equal(isWalletCancellationError(err), false, err.message);
    assert.equal(formatStellarEscrowError(err, "payment"), err.message);
    assert.equal(formatStellarEscrowError(err, "action"), err.message);
  }
});

test("formatStellarEscrowError maps genuine wallet cancellations", () => {
  const cancelErrors = [
    new Error("User declined access"),
    new Error("User declined to sign"),
    new Error("Varial (formerly Freighter) declined to sign the transaction."),
    new Error("User rejected the request"),
    new Error("User cancelled"),
    { code: 4001, message: "Rejected" },
  ];

  for (const err of cancelErrors) {
    assert.equal(isWalletCancellationError(err), true);
    assert.equal(
      formatStellarEscrowError(err, "payment"),
      "You cancelled the payment. Nothing was sent.",
    );
    assert.equal(
      formatStellarEscrowError(err, "action"),
      "You cancelled the transaction in your wallet.",
    );
  }
});

test("formatStellarEscrowError maps missing XLM and missing/low USDC errors", () => {
  assert.equal(
    formatStellarEscrowError(new Error("Account not found: GABC...")),
    "This wallet needs test XLM first.",
  );
  assert.equal(
    formatStellarEscrowError(new Error("tx_insufficient_fee")),
    "This wallet needs test XLM first.",
  );
  assert.equal(
    formatStellarEscrowError(new Error("HostError: Error(Contract, #10)")),
    "Add USDC to this wallet and get 10 test USDC first.",
  );
  assert.equal(
    formatStellarEscrowError(new Error("op_no_trust")),
    "Add USDC to this wallet and get 10 test USDC first.",
  );
  assert.equal(
    formatStellarEscrowError(new Error("balance is not sufficient to spend")),
    "Add USDC to this wallet and get 10 test USDC first.",
  );
});

test("resolveStudioStellarAddress defaults to the public testnet studio when empty", () => {
  for (const empty of [undefined, "", "   "]) {
    assert.deepEqual(resolveStudioStellarAddress(empty), {
      address: DEFAULT_STUDIO_STELLAR_ADDRESS,
      reason: null,
      isDefault: true,
    });
  }
});

test("resolveStudioStellarAddress allows valid override and rejects invalid non-empty value", () => {
  assert.deepEqual(resolveStudioStellarAddress(OTHER_STUDIO), {
    address: OTHER_STUDIO,
    reason: null,
    isDefault: false,
  });
  const invalid = resolveStudioStellarAddress("not-a-stellar-address");
  assert.equal(invalid.address, null);
  assert.equal(invalid.isDefault, false);
  assert.match(invalid.reason ?? "", /not a valid Stellar G-account/);
});

test("formatCardAmountUsdc trims trailing decimal zeros for receipt cards", () => {
  assert.equal(formatCardAmountUsdc("10.000000"), "10");
  assert.equal(formatCardAmountUsdc("10.0000000"), "10");
  assert.equal(formatCardAmountUsdc("10.500000"), "10.5");
  assert.equal(formatCardAmountUsdc("10"), "10");
  assert.equal(formatCardAmountUsdc("0.000000"), "0");
  assert.equal(formatCardAmountUsdc("  "), "0");
});
