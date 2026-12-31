import assert from "node:assert/strict";
import test from "node:test";
import {
  generateHybridSigningKeyPair,
  receiptKeysOf,
  signEscrowReceipt,
  signHybridReceiptAttestation,
  verifyEscrowReceipt,
  type EscrowReceiptFacts,
  type SignedEscrowReceipt,
} from "./index.js";

const FACTS: EscrowReceiptFacts = {
  receiptId: `esc_${"0f".repeat(32)}`,
  network: "stellar-testnet",
  contract: "CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6",
  paidFrom: "stellar-testnet",
  buyer: "GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC",
  studio: "GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW",
  token: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  amount: "100000000",
  status: "approved",
  openedAt: 1798615917,
  deadline: 1798702304,
  resolvedAt: 1798616087,
  readAt: 1798747200,
};
const keys = generateHybridSigningKeyPair();
const trusted = receiptKeysOf(keys);
const signed = signEscrowReceipt(FACTS, keys);

test("a signed escrow receipt checks out, also after a trip through JSON", () => {
  const copy = JSON.parse(JSON.stringify(signed)) as SignedEscrowReceipt;
  assert.deepEqual(verifyEscrowReceipt(copy, trusted), { valid: true, ed25519: true, mlDsa65: true });
});

test("changing any single fact breaks both signatures", () => {
  for (const field of Object.keys(FACTS) as (keyof EscrowReceiptFacts)[]) {
    const old = FACTS[field];
    const facts = { ...FACTS, [field]: typeof old === "number" ? old + 1 : `${old}x` } as EscrowReceiptFacts;
    assert.deepEqual(
      verifyEscrowReceipt({ ...signed, facts }, trusted),
      { valid: false, ed25519: false, mlDsa65: false },
      field,
    );
  }
});

test("one good signature is never enough", () => {
  const other = signEscrowReceipt(FACTS, generateHybridSigningKeyPair());
  const noPq = verifyEscrowReceipt({ ...signed, mlDsa65: other.mlDsa65 }, trusted);
  assert.deepEqual(noPq, { valid: false, ed25519: true, mlDsa65: false });
  const noEd = verifyEscrowReceipt({ ...signed, ed25519: other.ed25519 }, trusted);
  assert.deepEqual(noEd, { valid: false, ed25519: false, mlDsa65: true });
});

test("a receipt signed by anyone else is refused, and so is the default key set", () => {
  const stranger = signEscrowReceipt(FACTS, generateHybridSigningKeyPair());
  assert.equal(verifyEscrowReceipt(stranger, trusted).valid, false);
  assert.equal(verifyEscrowReceipt(signed).valid, false, "test keys are not the Grantis keys");
});

test("malformed receipts fail the check instead of throwing", () => {
  const bad = [
    {},
    { ...signed, version: 2 },
    { ...signed, facts: undefined },
    { ...signed, ed25519: { ...signed.ed25519, signature: "zz" }, mlDsa65: { publicKey: "", signature: "" } },
  ] as unknown as SignedEscrowReceipt[];
  for (const receipt of bad) assert.equal(verifyEscrowReceipt(receipt, trusted).valid, false);
});

test("signatures from the older receipt format can't be reused here", () => {
  const old = signHybridReceiptAttestation(
    {
      orderId: FACTS.receiptId,
      merchantHandle: "@studio",
      sourceChain: "stellar-testnet",
      settlementChain: "stellar-testnet",
      amountUsdcUnits: "10000000",
      paymentStatus: "paid",
      grantStatus: "granted",
      issuedAt: "2026-12-31T00:00:00.000Z",
    },
    keys,
  );
  const swapped: SignedEscrowReceipt = {
    ...signed,
    ed25519: { ...signed.ed25519, signature: old.ed25519SignatureHex },
    mlDsa65: { ...signed.mlDsa65, signature: old.mlDsa65SignatureHex },
  };
  assert.deepEqual(verifyEscrowReceipt(swapped, trusted), { valid: false, ed25519: false, mlDsa65: false });
});
