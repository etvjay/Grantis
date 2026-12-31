import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import test from "node:test";
import {
  generateHybridSigningKeyPair,
  signHybridReceiptAttestation,
  deriveEligibilityCommitment,
} from "@grantis-stellar/protocol";
import {
  createGrantisClient,
  GrantisAccessUnavailableError,
  GrantisApiError,
} from "./index.js";

function startMockGrantisApi() {
  const keys = generateHybridSigningKeyPair();
  const cohorts = new Map<string, { merkleRootHex: string; used: Set<string> }>();
  const orders = new Map<string, Record<string, unknown>>();

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};

    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    };

    if (req.method === "GET" && url.pathname === "/health") {
      return send(200, { ok: true, service: "paid-to-granted-api" });
    }
    if (req.method === "GET" && url.pathname === "/federation") {
      return send(200, { stellar_address: "studio*grantis.local", account_id: "GARWEYGO..." });
    }
    if (req.method === "POST" && url.pathname === "/v1/orders") {
      const order = {
        id: "ord_sdk_01",
        merchantHandle: "@studio",
        buyerFujiWallet: body.buyerFujiWallet,
        payment: { status: "awaiting_payment" },
        grant: { status: "not_ready" },
      };
      orders.set("ord_sdk_01", order);
      return send(201, { order, receiptToken: "tok_test_01" });
    }
    if (req.method === "GET" && url.pathname === "/v1/orders") {
      if (req.headers.authorization !== "Bearer op_secret") {
        return send(401, { error: "unauthorized_operator" });
      }
      return send(200, { orders: [{ id: "ord_sdk_01", grantStatus: url.searchParams.get("grantStatus") }] });
    }
    if (req.method === "POST" && url.pathname === "/v1/orders/ord_sdk_01/approval-tx") {
      return send(409, { error: "order_not_paid" });
    }
    if (req.method === "GET" && url.pathname.startsWith("/v1/access/")) {
      return send(503, { error: "access_unavailable", detail: "rpc_timeout" });
    }
    if (req.method === "GET" && url.pathname === "/v1/orders/ord_sdk_01/attestation") {
      const attestation = signHybridReceiptAttestation(
        {
          orderId: "ord_sdk_01",
          merchantHandle: "@studio",
          sourceChain: "base-sepolia",
          settlementChain: "stellar-testnet",
          amountUsdcUnits: "10000000",
          paymentStatus: "paid",
          grantStatus: "awaiting_approval",
          issuedAt: "2026-12-27T12:00:00.000Z",
        },
        keys,
      );
      return send(200, {
        attestation,
        issuerPublicKeys: {
          ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
          mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
        },
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/zk/cohorts") {
      if (req.headers.authorization !== "Bearer op_secret") {
        return send(401, { error: "unauthorized_operator" });
      }
      cohorts.set(body.cohortId, { merkleRootHex: body.merkleRootHex, used: new Set() });
      return send(201, { cohortId: body.cohortId, merkleRootHex: body.merkleRootHex });
    }
    if (req.method === "POST" && url.pathname === "/v1/zk/verify") {
      const cohort = cohorts.get(body.cohortId);
      if (!cohort) return send(404, { error: "cohort_not_found" });
      if (cohort.used.has(body.proof.nullifierHex)) {
        return send(409, { verified: false, reason: "nullifier_already_used" });
      }
      cohort.used.add(body.proof.nullifierHex);
      return send(200, { verified: true, backend: "local-merkle-commitment", nullifierHex: body.proof.nullifierHex });
    }
    send(404, { error: "not_found" });
  });

  return server;
}

test("@grantis-stellar/sdk unifies merchant, settlement (PQC + fail-closed), and user (ZK + receipts)", async () => {
  const server = startMockGrantisApi();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");

  try {
    const client = createGrantisClient({
      baseUrl: `http://127.0.0.1:${addr.port}`,
      operatorToken: "op_secret",
    });

    // 1. Core metadata
    assert.equal(client.core.story.invariant, "Paid is not granted.");
    assert.equal(client.core.lifecycle.length, 5);

    // 2. Settlement exact 6<->7dp math
    assert.equal(client.settlement.toStellarUnits(10_000_000n), 100_000_000n);
    assert.equal(client.settlement.toEvmUnits(100_000_000n), 10_000_000n);

    // 3. User creates order & merchant resolves handle
    const { order, receiptToken } = await client.user.createOrder({
      buyerFujiWallet: "0x1111111111111111111111111111111111111111",
    });
    assert.equal(receiptToken, "tok_test_01");
    assert.equal((order as { id: string }).id, "ord_sdk_01");

    const resolved = await client.merchant.resolveHandle("@studio");
    assert.equal(resolved.stellar_address, "studio*grantis.local");

    // 4. Unpaid order approval rejected
    await assert.rejects(
      () => client.merchant.submitApprovalTx("ord_sdk_01", "0x" + "a".repeat(64)),
      (err) => err instanceof GrantisApiError && err.status === 409 && err.code === "order_not_paid",
    );

    // 5. Fail-closed access read throws GrantisAccessUnavailableError on 503
    await assert.rejects(
      () => client.settlement.verifyAccess("0x1111111111111111111111111111111111111111"),
      (err) => err instanceof GrantisAccessUnavailableError && err.status === 503,
    );

    // 6. Hybrid PQC receipt attestation verified locally & tampering rejected
    const { attestation, issuerPublicKeys } = await client.settlement.getOrderAttestation("ord_sdk_01");
    const okPqc = client.settlement.verifyAttestationLocal(attestation, issuerPublicKeys);
    assert.equal(okPqc.valid, true);
    const badPqc = client.settlement.verifyAttestationLocal(
      {
        ...attestation,
        payload: { ...attestation.payload, amountUsdcUnits: "99999999" },
      },
      issuerPublicKeys,
    );
    assert.equal(badPqc.valid, false);

    // 7. ZK cohort eligibility proof + nullifier replay guard
    const cohortId = "cohort_winter_2026";
    const secret = "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20";
    const leaf = deriveEligibilityCommitment({ secretHex: secret, cohortId });
    const { rootHex, proof } = client.user.buildEligibilityProof({
      cohortId,
      secretHex: secret,
      leafCommitments: [leaf],
      leafIndex: 0,
    });
    await client.merchant.registerZkCohort(cohortId, rootHex);
    const firstZk = await client.user.verifyEligibilityProof(cohortId, proof);
    assert.equal(firstZk.verified, true);
    await assert.rejects(
      () => client.user.verifyEligibilityProof(cohortId, proof),
      (err) => err instanceof GrantisApiError && err.status === 409,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("merchant.listOrders sends the operator token and is refused without one", async () => {
  const server = startMockGrantisApi();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const operator = createGrantisClient({ baseUrl, operatorToken: "op_secret" });
    const { orders } = await operator.merchant.listOrders({ grantStatus: "awaiting_approval" });
    assert.deepEqual(orders, [{ id: "ord_sdk_01", grantStatus: "awaiting_approval" }]);

    const anonymous = createGrantisClient({ baseUrl });
    await assert.rejects(
      () => anonymous.merchant.listOrders(),
      (err) => err instanceof GrantisApiError && err.status === 401 && err.code === "unauthorized_operator",
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
