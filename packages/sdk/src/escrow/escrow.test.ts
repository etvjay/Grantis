import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { SorobanDataBuilder, StrKey, nativeToScVal } from "@stellar/stellar-sdk";
import { decodeFunctionData, parseAbi } from "viem";
import {
  CCTP_MESSAGE_TRANSMITTER,
  CCTP_TOKEN_MESSENGER,
  CROSS_CHAIN_ESCROW_CONTRACT_ID,
  SOURCE_CHAINS,
  TESTNET_USDC_CONTRACT_ID,
  cleanName,
  createCrossChainEscrowClient,
  createEscrowClient,
  crossChainOrderKey,
  encodeEscrowRequest,
  receiptFacts,
  receiptMatchesOrder,
  usdcUnits,
  verifyReceiptOnStellar,
  type CrossChainOrder,
  type EscrowOrder,
  type SignedEscrowReceipt,
} from "./index.js";
import { cursorLedger } from "./soroban.js";

const STUDIO = "GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW";
const BUYER = `0x${"ab".repeat(20)}` as const;
const SALT = "07".repeat(32);
const MESSENGER = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

const reply = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test("USDC amounts become exact units, and nothing is ever rounded", () => {
  assert.equal(usdcUnits("10"), 100_000_000n);
  assert.equal(usdcUnits("0.0000001"), 1n);
  for (const bad of ["", "-1", "1e3", "1,000", "0.12345678", ".5", "ten"]) {
    assert.throws(() => usdcUnits(bad), /not a USDC amount/, bad);
  }
});

test("the order key matches the one the contract computes", () => {
  // The contract's own test asserts this same value for the same inputs.
  assert.equal(
    crossChainOrderKey(6, BUYER, SALT),
    "8981d5eff3c7fa5d29e5b106c5039f194d3ca866562eca72b1243fea3a183438",
  );
});

test("the escrow request is 66 bytes: version, kind, studio, salt", () => {
  const account = encodeEscrowRequest(STUDIO, SALT);
  assert.equal(account.length, 2 + 66 * 2);
  assert.equal(account.slice(0, 6), "0x0100");
  assert.equal(account.slice(6, 70), StrKey.decodeEd25519PublicKey(STUDIO).toString("hex"));
  assert.equal(account.slice(70), SALT);
  assert.equal(encodeEscrowRequest(CROSS_CHAIN_ESCROW_CONTRACT_ID, SALT).slice(0, 6), "0x0101");
  assert.throws(() => encodeEscrowRequest(BUYER, SALT), /not a Stellar address/);
});

test("a cross-chain payment can only be received by the escrow", () => {
  const client = createCrossChainEscrowClient();
  const payment = client.preparePayment({ chain: "base-sepolia", buyer: BUYER, studio: STUDIO, amount: "10", salt: SALT });
  assert.equal(payment.receiptId, `xesc_${payment.orderKey}`);
  assert.equal(payment.approve.to, SOURCE_CHAINS["base-sepolia"].usdc);
  assert.equal(payment.pay.to, CCTP_TOKEN_MESSENGER);
  assert.equal(payment.pay.chainId, 84532);

  const { args } = decodeFunctionData({ abi: MESSENGER, data: payment.pay.data });
  const [amount, domain, recipient, , caller, maxFee, threshold, hook] = args;
  const escrow = `0x${StrKey.decodeContract(CROSS_CHAIN_ESCROW_CONTRACT_ID).toString("hex")}`;
  assert.equal(recipient, escrow);
  assert.equal(caller, escrow);
  assert.equal(domain, 27);
  assert.equal(threshold, 1000);
  assert.equal(hook, encodeEscrowRequest(STUDIO, SALT));
  // The fee sits on top, so at least the full 10 USDC arrives.
  assert.equal(amount - maxFee, 10_000_000n);
  assert.equal(payment.total, amount);
  assert.equal(maxFee, 5_000n);
});

test("the standard lane adds no fee", () => {
  const { pay, total } = createCrossChainEscrowClient().preparePayment({
    chain: "ethereum-sepolia",
    buyer: BUYER,
    studio: STUDIO,
    amount: "2.5",
    speed: "standard",
  });
  const { args } = decodeFunctionData({ abi: MESSENGER, data: pay.data });
  assert.deepEqual([total, args[0], args[5], args[6]], [2_500_000n, 2_500_000n, 0n, 2000]);
});

test("a payment the chain can't represent is refused", () => {
  const client = createCrossChainEscrowClient();
  const input = { chain: "base-sepolia", buyer: BUYER, studio: STUDIO } as const;
  assert.throws(() => client.preparePayment({ ...input, amount: "0" }), /six decimals/);
  assert.throws(() => client.preparePayment({ ...input, amount: "1.0000001" }), /six decimals/);
  assert.throws(() => client.preparePayment({ ...input, buyer: "0x12", amount: "1" }), /not an EVM address/);
});

test("a transfer waits until Circle has attested it", async () => {
  const get = (fake: typeof fetch) =>
    createCrossChainEscrowClient({ fetch: fake }).getTransfer("avalanche-fuji", `0x${"1".repeat(64)}`);
  assert.deepEqual(await get(reply(404, {})), { state: "waiting" });
  assert.deepEqual(
    await get(reply(200, { messages: [{ status: "pending_confirmations", message: "0x", attestation: "PENDING" }] })),
    { state: "waiting" },
  );
  assert.deepEqual(
    await get(reply(200, { messages: [{ status: "complete", message: "0xaa", attestation: "0xbb" }] })),
    { state: "ready", message: "0xaa", attestation: "0xbb" },
  );
  await assert.rejects(get(reply(500, {})), /HTTP 500/);
});

test("a refund is ready to collect until its nonce is used", async () => {
  const nonce = "cd".repeat(32);
  const message = `0x${"00".repeat(12)}${nonce}${"00".repeat(340)}`;
  const follow = (used: string) => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      if (!init) return new Response(JSON.stringify({ messages: [{ status: "complete", message, attestation: "0xbb" }] }));
      calls.push(String(init.body));
      return new Response(JSON.stringify({ result: used }));
    }) as unknown as typeof fetch;
    return createCrossChainEscrowClient({ fetch: fake })
      .getRefund("base-sepolia", "ff".repeat(32))
      .then((result) => ({ result, calls }));
  };
  const ready = await follow(`0x${"0".repeat(64)}`);
  assert.equal(ready.result.state, "ready");
  assert.ok(ready.calls[0].includes(nonce), "asks about this refund's own nonce");
  if (ready.result.state === "ready") assert.equal(ready.result.collect.to, CCTP_MESSAGE_TRANSMITTER);
  assert.deepEqual((await follow(`0x${"0".repeat(63)}1`)).result, { state: "delivered" });
});

test("writing without a signer explains itself", async () => {
  await assert.rejects(createEscrowClient().approve("00".repeat(32)), /Pass a signer/);
  await assert.rejects(createCrossChainEscrowClient().approve("00".repeat(32)), /Pass a signer/);
  await assert.rejects(createEscrowClient().getOrder("esc_123"), /64 lowercase hex/);
});

test("an event cursor tells which ledger the search has reached", () => {
  // From a live reply to a request that started at ledger 4,000,000 and searched 10,000.
  assert.equal(cursorLedger(`${(4_009_999n << 32n).toString()}-4294967295`), 4_009_999);
});

test("a receipt matches its order until anything about the order changes", () => {
  const order: EscrowOrder = {
    orderKey: SALT,
    status: "held",
    payer: STUDIO,
    beneficiary: STUDIO,
    refundTo: STUDIO,
    studio: STUDIO,
    token: TESTNET_USDC_CONTRACT_ID,
    amount: 100_000_000n,
    openedAt: 1,
    deadline: 2,
    resolvedAt: 0,
  };
  const receipt = { version: 1, facts: receiptFacts(order, 99) } as SignedEscrowReceipt;
  assert.equal(receipt.facts.receiptId, `esc_${SALT}`);
  assert.equal(receiptMatchesOrder(receipt, order), true);
  assert.equal(receiptMatchesOrder(receipt, { ...order, status: "approved", resolvedAt: 3 }), false);
  assert.equal(receiptMatchesOrder(receipt, { ...order, amount: 1n }), false);
  assert.equal(receiptMatchesOrder(receipt, { ...order, token: "CFAKE" }), false);

  const crossChain: CrossChainOrder = {
    ...order,
    buyer: BUYER,
    chain: SOURCE_CHAINS["base-sepolia"],
  };
  const facts = receiptFacts(crossChain);
  assert.equal(facts.receiptId, `xesc_${SALT}`);
  assert.equal(facts.paidFrom, "base-sepolia");
  assert.equal(facts.buyer, BUYER);
  assert.equal(facts.contract, CROSS_CHAIN_ESCROW_CONTRACT_ID);
});

test("names are tidied up, and anything that can't be a link is refused", () => {
  assert.equal(cleanName(" @Maya-Studio "), "maya-studio");
  for (const bad of ["", "@", "a", "-maya", "maya studio", "mäya", "a/b", "x".repeat(33)]) {
    assert.throws(() => cleanName(bad), /A name is/, bad);
  }
});

test("Stellar's check of a receipt is a yes, a no, or an error, and never a guess", async () => {
  const key = { ed25519PublicKey: "11".repeat(32), mlDsa65PublicKeySha256: "22".repeat(32) };
  const receipt: SignedEscrowReceipt = {
    version: 1,
    facts: {
      receiptId: "order_TEST", network: "stellar-testnet", contract: "C", paidFrom: "stellar-testnet", buyer: "G", studio: "G",
      token: "C", amount: "100000000", status: "approved", openedAt: 1, deadline: 2, resolvedAt: 3, readAt: 4,
    },
    ed25519: { publicKey: key.ed25519PublicKey, signature: "33".repeat(64) },
    mlDsa65: { publicKey: "44".repeat(1_952), signature: "55".repeat(3_309) },
  };
  const record = nativeToScVal({
    ed25519_pubkey: Buffer.from(key.ed25519PublicKey, "hex"),
    ml_dsa_65_pubkey_sha256: Buffer.from(key.mlDsa65PublicKeySha256, "hex"),
  });
  const good = {
    results: [{ auth: [], xdr: record.toXDR("base64") }],
    transactionData: new SorobanDataBuilder().build().toXDR("base64"),
    minResourceFee: "1",
  };
  let answer: object = good;
  const stellar = createServer((_, response) =>
    response.setHeader("content-type", "application/json").end(
      JSON.stringify({ jsonrpc: "2.0", id: 1, result: { latestLedger: 2 ** 31, events: [], ...answer } }),
    ),
  );
  await new Promise<void>((ready) => stellar.listen(0, "127.0.0.1", ready));
  // A network of its own, so the ledger number here doesn't reach the other tests.
  const at = { rpcUrl: `http://127.0.0.1:${(stellar.address() as AddressInfo).port}`, networkPassphrase: "receipts" };
  try {
    assert.equal(await verifyReceiptOnStellar(receipt, { ...at, trusted: key }), true);
    assert.equal(await verifyReceiptOnStellar(receipt, at), false, "good signatures, but not by Grantis's keys");
    const cut = { ...receipt, mlDsa65: { ...receipt.mlDsa65, signature: "55" } };
    assert.equal(await verifyReceiptOnStellar(cut, { ...at, trusted: key }), false);
    answer = { error: "HostError: Error(Crypto, InvalidInput)" };
    assert.equal(await verifyReceiptOnStellar(receipt, { ...at, trusted: key }), false);
    answer = { error: "HostError: Error(Storage, MissingValue)" };
    await assert.rejects(verifyReceiptOnStellar(receipt, { ...at, trusted: key }), /MissingValue/);
  } finally {
    stellar.close();
  }
});
