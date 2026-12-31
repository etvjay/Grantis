import assert from "node:assert/strict";
import test from "node:test";
import { receiptKeysOf, generateHybridSigningKeyPair } from "@grantis-stellar/protocol";
import {
  TESTNET_USDC_CONTRACT_ID,
  receiptFacts,
  verifyEscrowReceipt,
  type EscrowOrder,
  type SignedEscrowReceipt,
} from "@grantis-stellar/sdk/escrow";
import { createApiServer, type ApiConfig } from "./app.js";
import { factsToSign } from "./escrowReceipts.js";
import { OrderStore } from "./store.js";

const KEY = "0f".repeat(32);
const ORDER: EscrowOrder = {
  orderKey: KEY,
  status: "held",
  payer: "GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC",
  beneficiary: "GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC",
  refundTo: "GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC",
  studio: "GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW",
  token: TESTNET_USDC_CONTRACT_ID,
  amount: 100_000_000n,
  openedAt: 1798615917,
  deadline: 1798702304,
  resolvedAt: 0,
};

test("only a real USDC order that Stellar confirms gets signed", async () => {
  const say = (order: EscrowOrder | null) => async () => order && receiptFacts(order);
  const status = async (id: string, read: Parameters<typeof factsToSign>[1]) => (await factsToSign(id, read)).status;

  assert.equal(await status(`esc_${KEY}`, say(ORDER)), 200);
  assert.equal(await status(`esc_${KEY}`, say(null)), 404);
  assert.equal(await status(`esc_${KEY}`, say({ ...ORDER, token: "CFAKE" })), 422);
  assert.equal(await status(`esc_${KEY}`, () => Promise.reject(new Error("offline"))), 503);
  for (const id of ["ord_1", `esc_${KEY}0`, `esc_${KEY.toUpperCase()}`, KEY, `xxesc_${KEY}`]) {
    assert.equal(await status(id, () => assert.fail("must not reach Stellar")), 400, id);
  }
});

test("GET /v1/escrow-receipts/:id returns a receipt that verifies offline", async () => {
  const seed = "11".repeat(32);
  const before = process.env.ATTESTATION_SEED_HEX;
  process.env.ATTESTATION_SEED_HEX = seed;
  const asked: string[] = [];
  const config = {
    readEscrowOrder: async (kind, key) => (asked.push(`${kind}_${key}`), receiptFacts(ORDER)),
  } as Pick<ApiConfig, "readEscrowOrder"> as ApiConfig;
  const store = new OrderStore(":memory:");
  const server = createApiServer(store, config);
  if (before === undefined) delete process.env.ATTESTATION_SEED_HEX;
  else process.env.ATTESTATION_SEED_HEX = before;
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as { port: number };
    const response = await fetch(`http://127.0.0.1:${port}/v1/escrow-receipts/esc_${KEY}`);
    assert.equal(response.status, 200);
    const { receipt } = (await response.json()) as { receipt: SignedEscrowReceipt };
    assert.deepEqual(asked, [`esc_${KEY}`]);
    assert.equal(receipt.facts.status, "held");
    assert.equal(receipt.facts.amount, "100000000");
    const keys = receiptKeysOf(generateHybridSigningKeyPair(new Uint8Array(Buffer.from(seed, "hex"))));
    assert.equal(verifyEscrowReceipt(receipt, keys).valid, true);
    assert.equal(verifyEscrowReceipt(receipt).valid, false, "a test server must not pass as Grantis");

    const missing = await fetch(`http://127.0.0.1:${port}/v1/escrow-receipts/nonsense`);
    assert.equal(missing.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.close();
  }
});
