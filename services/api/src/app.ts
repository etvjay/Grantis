import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import {
  PASS_DURATION_30_DAYS_SECONDS,
  SUPPORT_MATRIX,
  computeOrderKey,
  computeRouteHash,
  deriveMuxedAddress,
  isSupportedOrderRoute,
  parseRawCctpV2Message,
  prepareDepositForBurnWithHookParams,
  createZkVerifierAdapter,
  generateHybridSigningKeyPair,
  signEscrowReceipt,
  signHybridReceiptAttestation,
  verifyHybridReceiptAttestation,
  type HybridReceiptAttestation,
  type SponsoredEligibilityProof,
} from "@grantis-stellar/protocol";
import { SiweAuthService, generateReceiptToken, hashReceiptToken } from "./auth.js";
import { factsToSign, type ReadEscrowOrder } from "./escrowReceipts.js";
import { createGasStation, type GasStation } from "./gasless.js";
import { buildStellarToml, resolveFederationName } from "./federation.js";
import {
  AccessUnavailableError,
  isValidEvmAddress,
  readLiveFujiAccess,
} from "./fujiAccess.js";
import type { PgOrderStore } from "./pgStore.js";
import type { OrderRecord, OrderStore } from "./store.js";

export type AnyOrderStore = OrderStore | PgOrderStore;

export interface ApiConfig {
  fujiRpcUrl: string;
  fujiUsdcAddress: `0x${string}`;
  fujiPassContractAddress: string | null;
  fujiExplorerUrl: string;
  stellarSourceChain: string;
  avalancheDestChain: string;
  stellarRouterContractId: string | null;
  stellarCctpForwarderId: string;
  stellarPayoutAccountG: string;
  stellarExplorerUrl: string;
  merchantHandle: string;
  offerId: string;
  netDueEvmUnits: bigint;
  netDueStellarUnits: bigint;
  orderTtlSeconds: number;
  fetchImpl?: typeof fetch;
  /** Stands in for Stellar in tests. */
  readEscrowOrder?: ReadEscrowOrder;
  /** Stands in for the gas wallet in tests. */
  gasStation?: GasStation;
}

export function buildReceipt(order: OrderRecord, config: ApiConfig) {
  return {
    id: order.id,
    orderKey: order.orderKey,
    routeHash: order.routeHash,
    offerId: order.offerId,
    merchantHandle: order.merchantHandle,
    buyerFujiWallet: order.buyerFujiWallet,
    invoice: {
      payoutAccountG: order.payoutAccountG,
      invoiceTag: order.invoiceTag,
      invoiceMuxedM: order.invoiceMuxedM,
      netDueEvmUnits: order.netDueEvmUnits,
      netDueStellarUnits: order.netDueStellarUnits,
      passDurationSeconds: order.passDurationSeconds,
      expiresAt: order.expiresAt,
    },
    // Core invariant: two separate tracks — paid is NEVER conflated with granted.
    payment: {
      status: order.paymentStatus,
      fujiBurnTxHash: order.fujiBurnTxHash,
      fujiBurnExplorerUrl: order.fujiBurnTxHash
        ? `${config.fujiExplorerUrl}/tx/${order.fujiBurnTxHash}`
        : null,
      cctpNonce: order.cctpNonce,
      stellarForwardTxHash: order.stellarForwardTxHash,
      stellarForwardExplorerUrl: order.stellarForwardTxHash
        ? `${config.stellarExplorerUrl}/tx/${order.stellarForwardTxHash}`
        : null,
      stellarLedgerSeq: order.stellarLedgerSeq,
      stellarEventIndex: order.stellarEventIndex,
      stellarSettledAmount: order.stellarSettledAmount,
      settlementRef: order.settlementRef,
      reviewReason: order.paymentReviewReason,
    },
    grant: {
      status: order.grantStatus,
      stellarApprovalTxHash: order.stellarApprovalTxHash,
      stellarApprovalExplorerUrl: order.stellarApprovalTxHash
        ? `${config.stellarExplorerUrl}/tx/${order.stellarApprovalTxHash}`
        : null,
      axelarCommandId: order.axelarCommandId,
      payloadHash: order.payloadHash,
      fujiGrantTxHash: order.fujiGrantTxHash,
      fujiGrantExplorerUrl: order.fujiGrantTxHash
        ? `${config.fujiExplorerUrl}/tx/${order.fujiGrantTxHash}`
        : null,
      fujiGrantBlock: order.fujiGrantBlock,
      passGrantedAt: order.passGrantedAt,
      passExpiresAt: order.passExpiresAt,
    },
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

const MAX_BODY_BYTES = 1_048_576; // 1 MiB

function isAuthorizedOperator(req: IncomingMessage): boolean {
  const expected = process.env.OPERATOR_API_TOKEN?.trim();
  if (!expected) {
    // Fail closed unless local dev/tests opt in explicitly.
    return process.env.ALLOW_UNAUTHENTICATED_OPERATOR === "1";
  }
  const authHeader = req.headers["authorization"] ?? "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const actual = authHeader.slice(7).trim();
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): void {
  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  const corsHeaders: Record<string, string> = allowedOrigin
    ? {
        "access-control-allow-origin": allowedOrigin,
        "access-control-allow-credentials": "true",
        vary: "Origin",
      }
    : {
        "access-control-allow-origin": "*",
      };
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    ...corsHeaders,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,authorization",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

class BadJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadJsonError";
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new BadJsonError("payload_too_large");
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new BadJsonError("invalid_json");
  }
}

function isTxHash(value: unknown): value is string {
  return typeof value === "string" && /^(0x)?[0-9a-fA-F]{64}$/.test(value);
}

export function createApiServer(store: AnyOrderStore, config: ApiConfig) {
  const siwe = new SiweAuthService();
  const buyerSessions = new Map<string, `0x${string}`>();
  // Stable issuer keys: without a seed, every restart would sign with a different identity.
  const seedHex = process.env.ATTESTATION_SEED_HEX?.trim();
  if (seedHex && !/^[0-9a-fA-F]{64}$/.test(seedHex)) {
    throw new Error("ATTESTATION_SEED_HEX must be 64 hex characters");
  }
  const pqcKeys = generateHybridSigningKeyPair(
    seedHex ? new Uint8Array(Buffer.from(seedHex, "hex")) : undefined,
  );
  const gas =
    config.gasStation ??
    createGasStation({
      store,
      stellarSecret: process.env.GAS_STELLAR_SECRET?.trim() || undefined,
      evmKey: process.env.GAS_EVM_KEY?.trim() || undefined,
    });
  let lastSweep = 0;
  const zkVerifier = createZkVerifierAdapter("local-merkle-commitment");
  const zkCohorts = new Map<string, { merkleRootHex: string; usedNullifiers: Set<string> }>();
  return createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        sendJson(res, 204, {});
        return;
      }

      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;

      if (req.method === "GET" && path === "/health") {
        sendJson(res, 200, { ok: true, service: "paid-to-granted-api" });
        return;
      }

      if (req.method === "POST" && path === "/v1/auth/siwe/challenge") {
        const body = await readJsonBody(req);
        if (typeof body.wallet !== "string" || !isValidEvmAddress(body.wallet)) {
          sendJson(res, 400, { error: "invalid_wallet_address" });
          return;
        }
        const host = typeof req.headers.host === "string" ? req.headers.host : "localhost:4000";
        const isHttps = req.headers["x-forwarded-proto"] === "https";
        const defaultUri = `${isHttps ? "https" : "http"}://${host}`;
        const challenge = siwe.issueChallenge({
          domain: host,
          uri: defaultUri,
          wallet: body.wallet,
          chainId: 43113,
        });
        sendJson(res, 200, challenge);
        return;
      }

      if (req.method === "POST" && path === "/v1/auth/siwe/verify") {
        const body = await readJsonBody(req);
        if (typeof body.nonce !== "string" || typeof body.signature !== "string") {
          sendJson(res, 400, { error: "missing_nonce_or_signature" });
          return;
        }
        const result = await siwe.verifyChallenge({
          nonce: body.nonce,
          signature: body.signature as `0x${string}`,
        });
        if (!result.ok) {
          sendJson(res, 401, { error: result.error });
          return;
        }
        const isHttps = req.headers["x-forwarded-proto"] === "https";
        const secureFlag = isHttps ? "; Secure" : "";
        const sessionToken = `sess_${randomBytes(18).toString("base64url")}`;
        const tokenHash = hashReceiptToken(sessionToken);
        const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
        if ("saveBuyerSession" in store) {
          await store.saveBuyerSession({ tokenHash, wallet: result.wallet, expiresAt });
        } else {
          buyerSessions.set(tokenHash, result.wallet);
        }
        sendJson(
          res,
          200,
          {
            authenticated: true,
            wallet: result.wallet,
            sessionToken,
          },
          {
            "set-cookie": `grantis_sess=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600${secureFlag}`,
          }
        );
        return;
      }

      if (req.method === "POST" && path === "/v1/auth/logout") {
        const authHeader =
          typeof req.headers["authorization"] === "string" ? req.headers["authorization"] : "";
        const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
        const cookieToken = readCookie(req, "grantis_sess");
        const token = bearerToken ?? cookieToken;
        if (token) {
          const tokenHash = hashReceiptToken(token);
          if ("deleteBuyerSession" in store) {
            await store.deleteBuyerSession(tokenHash);
          } else {
            buyerSessions.delete(tokenHash);
          }
        }
        sendJson(
          res,
          200,
          { loggedOut: true },
          {
            "set-cookie": "grantis_sess=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
          }
        );
        return;
      }

      if (req.method === "GET" && path === "/.well-known/stellar.toml") {
        const host = typeof req.headers.host === "string" ? req.headers.host : "localhost:4000";
        const toml = buildStellarToml({
          federationServerUrl: `http://${host}/federation`,
          networkPassphrase: "Test SDF Network ; September 2015",
          merchantHandle: config.merchantHandle,
          payoutAccountG: config.stellarPayoutAccountG,
          routerContractId: config.stellarRouterContractId,
        });
        res.writeHead(200, {
          "content-type": "text/plain; charset=utf-8",
          "access-control-allow-origin": "*",
        });
        res.end(toml);
        return;
      }

      if (req.method === "GET" && path === "/federation") {
        const q = url.searchParams.get("q") ?? "";
        const type = url.searchParams.get("type") ?? "name";
        if (type !== "name" || !q) {
          sendJson(res, 400, { detail: "unsupported_federation_query" });
          return;
        }
        const registry: Record<string, { payoutAccountG: string; routerContractId: string | null }> = {
          [config.merchantHandle.toLowerCase()]: {
            payoutAccountG: config.stellarPayoutAccountG,
            routerContractId: config.stellarRouterContractId,
          },
        };
        if ("listMerchants" in store) {
          const rows = await store.listMerchants();
          for (const m of rows) {
            registry[m.handle.toLowerCase()] = {
              payoutAccountG: m.payoutAccountG,
              routerContractId: m.routerContractId,
            };
          }
        }
        const entry = resolveFederationName(q, registry);
        if (!entry) {
          sendJson(res, 404, { detail: "handle_not_found" });
          return;
        }
        sendJson(res, 200, {
          stellar_address: entry.stellarAddress,
          account_id: entry.accountId,
        });
        return;
      }

      const memberResourceMatch = path.match(/^\/v1\/members\/([^/]+)\/resource$/);
      if (req.method === "GET" && memberResourceMatch) {
        const handleRaw = decodeURIComponent(memberResourceMatch[1]).toLowerCase();
        const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
        // Require a SIWE-authenticated buyer session (Bearer or HttpOnly cookie) so neither
        // a receipt link nor knowing another buyer's public 0x address can unlock the resource.
        const authHeader =
          typeof req.headers["authorization"] === "string" ? req.headers["authorization"] : "";
        const token = authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : readCookie(req, "grantis_sess");
        if (!token) {
          sendJson(res, 401, {
            error: "siwe_session_required",
            detail: "Sign in with your Fuji wallet via /v1/auth/siwe/verify to access members-only content.",
          });
          return;
        }
        const tokenHash = hashReceiptToken(token);
        const sessionWallet =
          "getBuyerSession" in store
            ? await store.getBuyerSession(tokenHash)
            : (buyerSessions.get(tokenHash) ?? null);
        if (!sessionWallet) {
          sendJson(res, 401, { error: "invalid_siwe_session" });
          return;
        }
        // Merchant isolation: fail closed unless THIS wallet holds a confirmed,
        // unexpired grant specifically for THIS merchant handle.
        const walletOrders = (await store.listOrders()).filter(
          (o) =>
            o.buyerFujiWallet.toLowerCase() === sessionWallet.toLowerCase() &&
            o.grantStatus === "granted"
        );
        const merchantMatch = walletOrders.find(
          (o) =>
            o.merchantHandle.toLowerCase() === handle &&
            (!o.passExpiresAt || Date.parse(o.passExpiresAt) > Date.now())
        );
        if (!merchantMatch) {
          sendJson(res, 403, {
            error: "pass_required",
            merchantHandle: handle,
            wallet: sessionWallet,
            detail: `No active grant found for ${handle}. Another merchant's pass or receipt link does not grant access here.`,
          });
          return;
        }
        let targetPassContract = config.fujiPassContractAddress;
        if ("getMerchantByHandle" in store) {
          const m = await store.getMerchantByHandle(handle);
          if (m?.passContractAddress) targetPassContract = m.passContractAddress;
        }
        try {
          const access = await readLiveFujiAccess({
            rpcUrl: config.fujiRpcUrl,
            passContractAddress: targetPassContract,
            wallet: sessionWallet,
            fetchImpl: config.fetchImpl,
          });
          if (!access.active) {
            sendJson(res, 403, {
              error: "pass_required",
              merchantHandle: handle,
              wallet: sessionWallet,
              checkedBlock: access.checkedBlock,
              detail: "Active 30-day Fuji pass required. Possession of a receipt link does not grant access.",
            });
            return;
          }
          sendJson(res, 200, {
            granted: true,
            merchantHandle: handle,
            wallet: sessionWallet,
            expiresAt: access.expiresAt,
            checkedBlock: access.checkedBlock,
            resource: {
              title: `${handle} Members-Only Access Hub`,
              kind: "members_only_booking_and_download",
              bookingUrl: `https://cal.example/${handle.replace(/^@/, "")}-members-30d`,
              downloadNote: "Unlocked by SIWE wallet ownership + live on-chain PaidGrantedPass verification on Avalanche Fuji.",
            },
          });
        } catch (err) {
          if (err instanceof AccessUnavailableError) {
            sendJson(res, 503, { error: "access_unavailable", detail: err.message });
            return;
          }
          throw err;
        }
        return;
      }

      if (req.method === "GET" && path === "/v1/routes") {
        sendJson(res, 200, { routes: SUPPORT_MATRIX });
        return;
      }

      if (req.method === "GET" && path === "/v1/merchants") {
        if ("listMerchants" in store) {
          const merchants = await store.listMerchants();
          sendJson(res, 200, { merchants });
          return;
        }
        sendJson(res, 200, {
          merchants: [
            {
              handle: config.merchantHandle,
              activeVersion: 1,
              payoutAccountG: config.stellarPayoutAccountG,
              routerContractId: config.stellarRouterContractId,
              passContractAddress: config.fujiPassContractAddress,
              netDueEvmUnits: config.netDueEvmUnits.toString(),
              netDueStellarUnits: config.netDueStellarUnits.toString(),
            },
          ],
        });
        return;
      }

      if (req.method === "POST" && path === "/v1/merchants") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("upsertMerchantVersion" in store)) {
          sendJson(res, 501, { error: "merchant_registry_requires_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.handle !== "string" ||
          typeof body.payoutAccountG !== "string" ||
          typeof body.routerContractId !== "string" ||
          typeof body.passContractAddress !== "string"
        ) {
          sendJson(res, 400, { error: "invalid_merchant_payload" });
          return;
        }
        const saved = await store.upsertMerchantVersion({
          handle: body.handle,
          payoutAccountG: body.payoutAccountG,
          routerContractId: body.routerContractId,
          passContractAddress: body.passContractAddress,
          netDueEvmUnits: typeof body.netDueEvmUnits === "string" ? body.netDueEvmUnits : undefined,
          netDueStellarUnits:
            typeof body.netDueStellarUnits === "string" ? body.netDueStellarUnits : undefined,
          updatedBy: typeof body.updatedBy === "string" ? body.updatedBy : "merchant_api",
        });
        sendJson(res, 201, saved);
        return;
      }

      const disableMerchantMatch = path.match(/^\/v1\/merchants\/([^/]+)\/disable$/);
      if (req.method === "POST" && disableMerchantMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("disableMerchant" in store)) {
          sendJson(res, 501, { error: "merchant_registry_requires_postgres" });
          return;
        }
        const handle = decodeURIComponent(disableMerchantMatch[1]);
        try {
          const updated = await store.disableMerchant(handle);
          sendJson(res, 200, updated);
        } catch {
          sendJson(res, 404, { error: "merchant_not_found" });
        }
        return;
      }

      if (req.method === "GET" && path === "/v1/policies") {
        if (!("listDelegationPolicies" in store)) {
          sendJson(res, 200, { policies: [] });
          return;
        }
        const handle = url.searchParams.get("merchantHandle") ?? undefined;
        const policies = await store.listDelegationPolicies(handle);
        sendJson(res, 200, { policies });
        return;
      }

      if (req.method === "POST" && path === "/v1/policies") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("createDelegationPolicy" in store)) {
          sendJson(res, 501, { error: "policies_require_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.merchantHandle !== "string" ||
          typeof body.allowedRouteHash !== "string" ||
          typeof body.allowedDurationSeconds !== "number" ||
          typeof body.dailyGrantCap !== "number" ||
          typeof body.expiresAt !== "string"
        ) {
          sendJson(res, 400, { error: "invalid_policy_payload" });
          return;
        }
        const policyId = `pol_${randomBytes(6).toString("hex")}`;
        const created = await store.createDelegationPolicy({
          policyId,
          merchantHandle: body.merchantHandle,
          allowedRouteHash: body.allowedRouteHash,
          allowedDurationSeconds: body.allowedDurationSeconds,
          dailyGrantCap: body.dailyGrantCap,
          expiresAt: body.expiresAt,
          createdBy: typeof body.createdBy === "string" ? body.createdBy : "merchant_api",
        });
        sendJson(res, 201, created);
        return;
      }

      const revokePolicyMatch = path.match(/^\/v1\/policies\/([^/]+)\/revoke$/);
      if (req.method === "POST" && revokePolicyMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("revokeDelegationPolicy" in store)) {
          sendJson(res, 501, { error: "policies_require_postgres" });
          return;
        }
        try {
          const updated = await store.revokeDelegationPolicy(decodeURIComponent(revokePolicyMatch[1]));
          sendJson(res, 200, updated);
        } catch {
          sendJson(res, 404, { error: "policy_not_found" });
        }
        return;
      }

      if (req.method === "POST" && path === "/v1/payout-rules") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("createPayoutRule" in store)) {
          sendJson(res, 501, { error: "payout_rules_require_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.merchantHandle !== "string" ||
          typeof body.recipientG !== "string" ||
          !/^G[A-Z2-7]{55}$/.test(body.recipientG) ||
          typeof body.amountPerOrderUnits !== "string" ||
          !/^\d+$/.test(body.amountPerOrderUnits) ||
          typeof body.dailyCapUnits !== "string" ||
          !/^\d+$/.test(body.dailyCapUnits) ||
          typeof body.expiresAt !== "string" ||
          Number.isNaN(Date.parse(body.expiresAt))
        ) {
          sendJson(res, 400, { error: "invalid_payout_rule_payload" });
          return;
        }
        if (
          BigInt(body.amountPerOrderUnits) <= 0n ||
          BigInt(body.dailyCapUnits) < BigInt(body.amountPerOrderUnits)
        ) {
          sendJson(res, 400, { error: "invalid_payout_rule_amounts" });
          return;
        }
        const created = await store.createPayoutRule({
          ruleId: `rule_${randomBytes(6).toString("hex")}`,
          merchantHandle: body.merchantHandle,
          recipientG: body.recipientG,
          amountPerOrderUnits: body.amountPerOrderUnits,
          dailyCapUnits: body.dailyCapUnits,
          expiresAt: new Date(body.expiresAt).toISOString(),
        });
        sendJson(res, 201, { rule: created });
        return;
      }

      const revokeRuleMatch = path.match(/^\/v1\/payout-rules\/([^/]+)\/revoke$/);
      if (req.method === "POST" && revokeRuleMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("revokePayoutRule" in store)) {
          sendJson(res, 501, { error: "payout_rules_require_postgres" });
          return;
        }
        try {
          const updated = await store.revokePayoutRule(decodeURIComponent(revokeRuleMatch[1]));
          sendJson(res, 200, updated);
        } catch {
          sendJson(res, 404, { error: "rule_not_found" });
        }
        return;
      }

      const executeRuleMatch = path.match(/^\/v1\/payout-rules\/([^/]+)\/execute$/);
      if (req.method === "POST" && executeRuleMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("evaluateAndReservePayoutRule" in store)) {
          sendJson(res, 501, { error: "payout_rules_require_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.orderId !== "string" ||
          typeof body.amountUnits !== "string" ||
          !/^\d+$/.test(body.amountUnits) ||
          BigInt(body.amountUnits) <= 0n
        ) {
          sendJson(res, 400, { error: "invalid_execute_payload" });
          return;
        }
        const order = await store.getOrderById(body.orderId);
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        if (order.paymentStatus !== "paid") {
          sendJson(res, 409, { error: "order_not_paid" });
          return;
        }
        const outcome = await store.evaluateAndReservePayoutRule({
          ruleId: decodeURIComponent(executeRuleMatch[1]),
          orderId: body.orderId,
          amountUnits: body.amountUnits,
          executionId: `exec_${randomBytes(6).toString("hex")}`,
          expectedMerchantHandle: order.merchantHandle,
        });
        sendJson(res, outcome.allowed ? 200 : 409, outcome);
        return;
      }

      if (req.method === "POST" && path === "/v1/standby-offers") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("issueStandbyOffer" in store)) {
          sendJson(res, 501, { error: "standby_requires_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.cohortId !== "string" ||
          typeof body.vacancyId !== "string" ||
          typeof body.recipientAddress !== "string" ||
          typeof body.expiresAt !== "string" ||
          Number.isNaN(Date.parse(body.expiresAt))
        ) {
          sendJson(res, 400, { error: "invalid_standby_offer_payload" });
          return;
        }
        try {
          const offer = await store.issueStandbyOffer({
            offerId: `off_${randomBytes(6).toString("hex")}`,
            cohortId: body.cohortId,
            vacancyId: body.vacancyId,
            recipientAddress: body.recipientAddress,
            expiresAt: new Date(body.expiresAt).toISOString(),
          });
          sendJson(res, 201, { offer });
        } catch {
          sendJson(res, 409, { error: "active_offer_exists_for_vacancy" });
        }
        return;
      }

      const acceptStandbyMatch = path.match(/^\/v1\/standby-offers\/([^/]+)\/accept$/);
      if (req.method === "POST" && acceptStandbyMatch) {
        if (!("acceptStandbyOffer" in store)) {
          sendJson(res, 501, { error: "standby_requires_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (typeof body.fundingTxHash !== "string" || !/^(0x)?[0-9a-fA-F]{64}$/.test(body.fundingTxHash)) {
          sendJson(res, 400, { error: "invalid_funding_tx_hash" });
          return;
        }
        const result = await store.acceptStandbyOffer({
          offerId: decodeURIComponent(acceptStandbyMatch[1]),
          fundingTxHash: body.fundingTxHash,
        });
        sendJson(res, result.accepted ? 200 : 409, result);
        return;
      }

      if (req.method === "POST" && path === "/v1/reschedule-proposals") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("createRescheduleProposal" in store)) {
          sendJson(res, 501, { error: "reschedule_requires_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (
          typeof body.orderId !== "string" ||
          typeof body.oldDate !== "string" ||
          typeof body.newDate !== "string" ||
          typeof body.responseDeadline !== "string" ||
          typeof body.refundTerms !== "string"
        ) {
          sendJson(res, 400, { error: "invalid_reschedule_payload" });
          return;
        }
        const proposal = await store.createRescheduleProposal({
          proposalId: `prop_${randomBytes(6).toString("hex")}`,
          orderId: body.orderId,
          oldDate: new Date(body.oldDate).toISOString(),
          newDate: new Date(body.newDate).toISOString(),
          responseDeadline: new Date(body.responseDeadline).toISOString(),
          refundTerms: body.refundTerms,
        });
        sendJson(res, 201, { proposal });
        return;
      }

      const resolveRescheduleMatch = path.match(/^\/v1\/reschedule-proposals\/([^/]+)\/resolve$/);
      if (req.method === "POST" && resolveRescheduleMatch) {
        if (!("resolveRescheduleProposal" in store)) {
          sendJson(res, 501, { error: "reschedule_requires_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        const choice =
          body.choice === "move" || body.choice === "refund" ? body.choice : undefined;
        const result = await store.resolveRescheduleProposal({
          proposalId: decodeURIComponent(resolveRescheduleMatch[1]),
          choice,
        });
        sendJson(res, result.resolved ? 200 : 404, result);
        return;
      }

      const roundStatementMatch = path.match(/^\/v1\/rounds\/([^/]+)\/statement$/);
      if (req.method === "GET" && roundStatementMatch) {
        if (!("getRoundStatement" in store)) {
          sendJson(res, 501, { error: "round_statement_requires_postgres" });
          return;
        }
        const statement = await store.getRoundStatement(
          decodeURIComponent(roundStatementMatch[1])
        );
        sendJson(res, 200, { statement });
        return;
      }

      if (req.method === "GET" && path === "/v1/config") {
        sendJson(res, 200, {
          merchantHandle: config.merchantHandle,
          offerId: config.offerId,
          netDueEvmUnits: config.netDueEvmUnits.toString(),
          netDueStellarUnits: config.netDueStellarUnits.toString(),
          passDurationSeconds: Number(PASS_DURATION_30_DAYS_SECONDS),
          avalanche: {
            chainId: 43113,
            usdcAddress: config.fujiUsdcAddress,
            passContractAddress: config.fujiPassContractAddress,
            axelarId: config.avalancheDestChain,
          },
          stellar: {
            cctpForwarder: config.stellarCctpForwarderId,
            routerContractId: config.stellarRouterContractId,
            payoutAccountG: config.stellarPayoutAccountG,
            axelarId: config.stellarSourceChain,
          },
        });
        return;
      }

      if (req.method === "POST" && path === "/v1/orders") {
        const body = await readJsonBody(req);
        const buyerWallet = body.buyerFujiWallet;
        if (typeof buyerWallet !== "string" || !isValidEvmAddress(buyerWallet)) {
          sendJson(res, 400, { error: "invalid_buyer_wallet" });
          return;
        }

        // Reject unsupported network/asset/action combinations before funds move.
        const supported = isSupportedOrderRoute({
          sourceChain: typeof body.sourceChain === "string" ? body.sourceChain : "avalanche-fuji",
          destinationChain:
            typeof body.destinationChain === "string" ? body.destinationChain : "stellar-testnet",
          asset: typeof body.asset === "string" ? body.asset : "USDC",
          action: typeof body.action === "string" ? body.action : "grant_30d_pass",
        });
        if (!supported) {
          sendJson(res, 400, { error: "unsupported_route" });
          return;
        }

        // Snapshot merchant route terms at invoice creation; reject disabled handles.
        const requestedHandle =
          typeof body.merchantHandle === "string" ? body.merchantHandle : config.merchantHandle;
        let payoutAccountG = config.stellarPayoutAccountG;
        let routerContractId = config.stellarRouterContractId;
        let passContractAddress = config.fujiPassContractAddress;
        let merchantHandle = config.merchantHandle;
        let netDueEvmUnits = config.netDueEvmUnits;
        let netDueStellarUnits = config.netDueStellarUnits;

        if ("getMerchantByHandle" in store) {
          const found = await store.getMerchantByHandle(requestedHandle);
          if (found) {
            if (found.status !== "active") {
              sendJson(res, 409, { error: "merchant_disabled", merchantHandle: found.handle });
              return;
            }
            merchantHandle = found.handle;
            payoutAccountG = found.payoutAccountG;
            routerContractId = found.routerContractId;
            passContractAddress = found.passContractAddress;
            netDueEvmUnits = BigInt(found.netDueEvmUnits);
            netDueStellarUnits = BigInt(found.netDueStellarUnits);
          } else if (requestedHandle.toLowerCase() !== config.merchantHandle.toLowerCase()) {
            sendJson(res, 404, { error: "merchant_not_found", merchantHandle: requestedHandle });
            return;
          }
        }
        if (!routerContractId || !passContractAddress) {
          sendJson(res, 503, { error: "router_not_configured" });
          return;
        }

        const invoiceTag = await store.nextInvoiceTag();
        const invoiceMuxedM = deriveMuxedAddress(payoutAccountG, invoiceTag);
        const preId = `ord_tag_${invoiceTag.toString()}`;
        const orderKey = computeOrderKey(preId);
        const routeHash = computeRouteHash({
          sourceChain: config.stellarSourceChain,
          destinationChain: config.avalancheDestChain,
          stellarRouterId: routerContractId ?? config.stellarCctpForwarderId,
          avalanchePassAddress: (passContractAddress ??
            "0x0000000000000000000000000000000000000000") as `0x${string}`,
        });
        const expiresAt = new Date(Date.now() + config.orderTtlSeconds * 1000).toISOString();
        const receiptToken = generateReceiptToken();
        const receiptTokenHash = hashReceiptToken(receiptToken);

        const order = await store.createOrder({
          orderKey,
          routeHash,
          offerId: config.offerId,
          merchantHandle,
          buyerFujiWallet: buyerWallet,
          payoutAccountG,
          invoiceTag,
          invoiceMuxedM,
          netDueEvmUnits: netDueEvmUnits.toString(),
          netDueStellarUnits: netDueStellarUnits.toString(),
          passDurationSeconds: Number(PASS_DURATION_30_DAYS_SECONDS),
          expiresAt,
          receiptTokenHash,
        } as never);

        const burnParams = prepareDepositForBurnWithHookParams({
          stellarNetDueUnits: netDueStellarUnits,
          cctpForwarderContractId: config.stellarCctpForwarderId,
          sourceUsdcAddress: (supported.usdcAddress ?? config.fujiUsdcAddress) as `0x${string}`,
          invoiceMuxedAddress: invoiceMuxedM,
        });

        sendJson(res, 201, {
          order: buildReceipt(order, config),
          receiptToken,
          depositForBurnWithHook: {
            ...burnParams,
            amount: burnParams.amount.toString(),
            maxFee: burnParams.maxFee.toString(),
          },
        });
        return;
      }

      if (req.method === "GET" && path === "/v1/orders") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        const paymentStatus = url.searchParams.get("paymentStatus") ?? undefined;
        const grantStatus = url.searchParams.get("grantStatus") ?? undefined;
        const buyerFujiWallet = url.searchParams.get("buyerFujiWallet") ?? undefined;
        const orders = await store.listOrders({
          paymentStatus: paymentStatus as never,
          grantStatus: grantStatus as never,
          buyerFujiWallet,
        });
        sendJson(res, 200, { orders: orders.map((o) => buildReceipt(o, config)) });
        return;
      }

      const orderMatch = path.match(/^\/v1\/orders\/([^/]+)$/);
      if (req.method === "GET" && orderMatch) {
        const order = await store.getOrderById(decodeURIComponent(orderMatch[1]));
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        sendJson(res, 200, { order: buildReceipt(order, config) });
        return;
      }

      const paymentTxMatch = path.match(/^\/v1\/orders\/([^/]+)\/payment-tx$/);
      if (req.method === "POST" && paymentTxMatch) {
        const order = await store.getOrderById(decodeURIComponent(paymentTxMatch[1]));
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        const body = await readJsonBody(req);
        if (!isTxHash(body.txHash)) {
          sendJson(res, 400, { error: "invalid_tx_hash" });
          return;
        }
        const normalizedTx = body.txHash.toLowerCase();
        if (order.fujiBurnTxHash && order.fujiBurnTxHash.toLowerCase() !== normalizedTx) {
          sendJson(res, 409, { error: "conflicting_payment_tx" });
          return;
        }
        const nextPaymentStatus =
          order.paymentStatus === "awaiting_payment" ? "confirming" : order.paymentStatus;
        const updated = (await store.updateOrder(order.id, {
          fujiBurnTxHash: normalizedTx,
          paymentStatus: nextPaymentStatus,
        }))!;
        sendJson(res, 200, { order: buildReceipt(updated, config) });
        return;
      }

      const orderPayoutsMatch = path.match(/^\/v1\/orders\/([^/]+)\/payouts$/);
      if (orderPayoutsMatch) {
        const orderId = decodeURIComponent(orderPayoutsMatch[1]);
        const order = await store.getOrderById(orderId);
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        if (!("listOrderPayouts" in store)) {
          sendJson(res, 501, { error: "payouts_require_postgres" });
          return;
        }
        if (req.method === "GET") {
          const payouts = await store.listOrderPayouts(orderId);
          const totalOut = payouts.reduce((acc, p) => acc + BigInt(p.amountUnits), 0n);
          const settled = BigInt(order.stellarSettledAmount ?? "0");
          sendJson(res, 200, {
            orderId,
            settledUnits: settled.toString(),
            payoutsTotalUnits: totalOut.toString(),
            studioRetainedUnits: settled >= totalOut ? (settled - totalOut).toString() : "0",
            payouts,
          });
          return;
        }
        if (req.method === "POST") {
          if (!isAuthorizedOperator(req)) {
            sendJson(res, 401, { error: "unauthorized_operator" });
            return;
          }
          if (order.paymentStatus !== "paid") {
            sendJson(res, 409, { error: "order_not_paid" });
            return;
          }
          const body = await readJsonBody(req);
          if (typeof body.recipientG !== "string" || typeof body.amountUnits !== "string") {
            sendJson(res, 400, { error: "invalid_payout_payload" });
            return;
          }
          const amt = BigInt(body.amountUnits);
          const settled = BigInt(order.stellarSettledAmount ?? order.netDueStellarUnits);
          const existingPayouts = await store.listOrderPayouts(orderId);
          const alreadyAllocated = existingPayouts
            .filter((p) => p.recipientG !== body.recipientG)
            .reduce((acc, p) => acc + BigInt(p.amountUnits), 0n);
          if (amt <= 0n || alreadyAllocated + amt > settled) {
            sendJson(res, 400, {
              error: "payout_exceeds_settled",
              settledUnits: settled.toString(),
              alreadyAllocatedUnits: alreadyAllocated.toString(),
              remainingUnits: (settled > alreadyAllocated ? settled - alreadyAllocated : 0n).toString(),
            });
            return;
          }
          const created = await store.createOrderPayout({
            payoutId: `pay_${randomBytes(6).toString("hex")}`,
            orderId,
            recipientRole: typeof body.recipientRole === "string" ? body.recipientRole : "instructor",
            recipientG: body.recipientG,
            amountUnits: amt.toString(),
          });
          sendJson(res, 201, { payout: created });
          return;
        }
      }

      const confirmPayoutMatch = path.match(/^\/v1\/orders\/([^/]+)\/payouts\/([^/]+)\/confirm$/);
      if (req.method === "POST" && confirmPayoutMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        if (!("confirmOrderPayout" in store)) {
          sendJson(res, 501, { error: "payouts_require_postgres" });
          return;
        }
        const body = await readJsonBody(req);
        if (!isTxHash(body.stellarTxHash)) {
          sendJson(res, 400, { error: "invalid_tx_hash" });
          return;
        }
        const resConfirm = await store.confirmOrderPayout({
          orderId: decodeURIComponent(confirmPayoutMatch[1]),
          payoutId: decodeURIComponent(confirmPayoutMatch[2]),
          stellarTxHash: body.stellarTxHash,
        });
        if (!resConfirm.ok) {
          sendJson(res, resConfirm.error === "payout_not_found" ? 404 : 409, {
            error: resConfirm.error,
          });
          return;
        }
        sendJson(res, 200, {
          payout: resConfirm.payout,
          idempotentReplay: resConfirm.idempotentReplay,
        });
        return;
      }

      const approvalChallengeMatch = path.match(/^\/v1\/orders\/([^/]+)\/approval-challenge$/);
      if (req.method === "POST" && approvalChallengeMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        const order = await store.getOrderById(decodeURIComponent(approvalChallengeMatch[1]));
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        if (order.paymentStatus !== "paid") {
          sendJson(res, 409, {
            error: "order_not_paid",
            paymentStatus: order.paymentStatus,
          });
          return;
        }
        sendJson(res, 200, {
          challengeId: `chg_${randomBytes(8).toString("hex")}`,
          nonce: randomBytes(16).toString("hex"),
          expiresAt: new Date(Date.now() + 120_000).toISOString(),
          orderId: order.id,
          orderKey: order.orderKey,
          routeHash: order.routeHash,
          settlementRef: order.settlementRef,
          beneficiary: order.buyerFujiWallet,
          durationSeconds: order.passDurationSeconds,
          stellarRouterContractId: config.stellarRouterContractId,
        });
        return;
      }

      const approvalTxMatch = path.match(/^\/v1\/orders\/([^/]+)\/approval-tx$/);
      if (req.method === "POST" && approvalTxMatch) {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        const order = await store.getOrderById(decodeURIComponent(approvalTxMatch[1]));
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        // Strict invariant: unpaid orders can never be approved for grant dispatch.
        if (order.paymentStatus !== "paid") {
          sendJson(res, 409, {
            error: "order_not_paid",
            paymentStatus: order.paymentStatus,
          });
          return;
        }
        const body = await readJsonBody(req);
        if (!isTxHash(body.txHash)) {
          sendJson(res, 400, { error: "invalid_tx_hash" });
          return;
        }
        const normalizedTx = body.txHash.toLowerCase();
        if (
          order.stellarApprovalTxHash &&
          order.stellarApprovalTxHash.toLowerCase() !== normalizedTx
        ) {
          sendJson(res, 409, { error: "conflicting_approval_tx" });
          return;
        }
        const nextGrantStatus =
          order.grantStatus === "awaiting_approval" ? "approval_submitted" : order.grantStatus;
        const updated = (await store.updateOrder(order.id, {
          stellarApprovalTxHash: normalizedTx,
          grantStatus: nextGrantStatus,
        }))!;
        sendJson(res, 200, { order: buildReceipt(updated, config) });
        return;
      }

function resolveAttestationSourceChain(cctpMessageHex: string | null): string {
  if (cctpMessageHex && cctpMessageHex.startsWith("0x")) {
    try {
      const parsed = parseRawCctpV2Message(cctpMessageHex as `0x${string}`);
      if (parsed.sourceDomain === 0) return "ethereum-sepolia";
      if (parsed.sourceDomain === 1) return "avalanche-fuji";
      if (parsed.sourceDomain === 6) return "base-sepolia";
    } catch {
      // Fall back when message cannot be parsed.
    }
  }
  return "avalanche-fuji";
}

      if (req.method === "GET" && path === "/v1/gasless") {
        // Public addresses, so anyone can check this wallet holds gas money and no USDC.
        sendJson(res, 200, { wallets: gas.wallets, payments: await gas.payments() });
        return;
      }
      if (req.method === "POST" && (path === "/v1/gasless/stellar" || path === "/v1/gasless/refund")) {
        const body = await readJsonBody(req);
        const answer = path.endsWith("stellar") ? await gas.sponsor(body.transaction) : await gas.refund(body.order);
        sendJson(res, answer.status, answer.status === 200 ? answer.body : { error: answer.error });
        return;
      }
      if (req.method === "POST" && path === "/v1/gasless/pay") {
        const answer = await gas.pay(await readJsonBody(req));
        const { status } = answer;
        sendJson(res, status, answer.status === 200 ? answer.body : { error: answer.error, sent: answer.sent });
        return;
      }
      if (req.method === "POST" && path === "/v1/gasless/open") {
        const answer = await gas.open(await readJsonBody(req));
        sendJson(res, answer.status, answer.status === 200 ? answer.body : { error: answer.error });
        return;
      }
      if (path === "/v1/gasless/sweep") {
        // Called on a schedule. Anyone may call it: it only finishes refunds that are already due.
        if (Date.now() - lastSweep < 20_000) {
          sendJson(res, 200, { found: 0, sent: 0 });
          return;
        }
        lastSweep = Date.now();
        sendJson(res, 200, await gas.sweep());
        return;
      }

      const escrowReceiptMatch = path.match(/^\/v1\/escrow-receipts\/([^/]+)$/);
      if (req.method === "GET" && escrowReceiptMatch) {
        const found = await factsToSign(escrowReceiptMatch[1], config.readEscrowOrder);
        if (found.status !== 200) {
          sendJson(res, found.status, { error: found.error });
          return;
        }
        sendJson(res, 200, { receipt: signEscrowReceipt(found.facts, pqcKeys) });
        return;
      }

      const attestationMatch = path.match(/^\/v1\/orders\/([^/]+)\/attestation$/);
      if (req.method === "GET" && attestationMatch) {
        const order = await store.getOrderById(decodeURIComponent(attestationMatch[1]));
        if (!order) {
          sendJson(res, 404, { error: "order_not_found" });
          return;
        }
        const attestation = signHybridReceiptAttestation(
          {
            orderId: order.id,
            merchantHandle: order.merchantHandle,
            sourceChain: resolveAttestationSourceChain(order.cctpMessageHex),
            settlementChain: "stellar-testnet",
            amountUsdcUnits: order.netDueEvmUnits,
            paymentStatus: order.paymentStatus,
            grantStatus: order.grantStatus,
            issuedAt: order.createdAt,
            txRef: order.stellarForwardTxHash ?? order.fujiBurnTxHash ?? undefined,
          },
          pqcKeys,
        );
        sendJson(res, 200, {
          attestation,
          issuerPublicKeys: {
            ed25519PublicKeyHex: pqcKeys.ed25519PublicKeyHex,
            mlDsa65PublicKeyHex: pqcKeys.mlDsa65PublicKeyHex,
          },
        });
        return;
      }

      if (req.method === "POST" && path === "/v1/attestations/verify") {
        const body = await readJsonBody(req);
        const attestation = body.attestation as HybridReceiptAttestation | undefined;
        if (!attestation || typeof attestation !== "object") {
          sendJson(res, 400, { error: "missing_attestation" });
          return;
        }
        const result = verifyHybridReceiptAttestation(attestation, {
          ed25519PublicKeyHex: pqcKeys.ed25519PublicKeyHex,
          mlDsa65PublicKeyHex: pqcKeys.mlDsa65PublicKeyHex,
        });
        sendJson(res, result.valid ? 200 : 400, result);
        return;
      }

      if (req.method === "POST" && path === "/v1/zk/cohorts") {
        if (!isAuthorizedOperator(req)) {
          sendJson(res, 401, { error: "unauthorized_operator" });
          return;
        }
        const body = await readJsonBody(req);
        const cohortId = typeof body.cohortId === "string" ? body.cohortId.trim() : "";
        const merkleRootHex = typeof body.merkleRootHex === "string" ? body.merkleRootHex.trim() : "";
        if (!cohortId || !/^[0-9a-fA-F]{64}$/.test(merkleRootHex)) {
          sendJson(res, 400, { error: "invalid_cohort_root" });
          return;
        }
        zkCohorts.set(cohortId, {
          merkleRootHex: merkleRootHex.toLowerCase(),
          usedNullifiers: new Set<string>(),
        });
        sendJson(res, 201, { cohortId, merkleRootHex: merkleRootHex.toLowerCase() });
        return;
      }

      if (req.method === "POST" && path === "/v1/zk/verify") {
        const body = await readJsonBody(req);
        const proof = body.proof as SponsoredEligibilityProof | undefined;
        const cohortId = typeof body.cohortId === "string" ? body.cohortId.trim() : proof?.cohortId ?? "";
        const cohort = zkCohorts.get(cohortId);
        if (!cohort) {
          sendJson(res, 404, { error: "cohort_not_found" });
          return;
        }
        if (!proof || typeof proof !== "object") {
          sendJson(res, 400, { error: "missing_proof" });
          return;
        }
        const result = await zkVerifier.verify({
          proof,
          expectedCohortId: cohortId,
          expectedMerkleRootHex: cohort.merkleRootHex,
          usedNullifiers: cohort.usedNullifiers,
        });
        if (!result.verified) {
          const status = result.reason === "nullifier_already_used" ? 409 : 400;
          sendJson(res, status, result);
          return;
        }
        cohort.usedNullifiers.add(result.nullifierHex.toLowerCase());
        sendJson(res, 200, result);
        return;
      }

      const accessMatch = path.match(/^\/v1\/access\/([^/]+)$/);
      if (req.method === "GET" && accessMatch) {
        const wallet = decodeURIComponent(accessMatch[1]);
        if (!isValidEvmAddress(wallet)) {
          sendJson(res, 400, { error: "invalid_wallet_address" });
          return;
        }
        try {
          const access = await readLiveFujiAccess({
            rpcUrl: config.fujiRpcUrl,
            passContractAddress: config.fujiPassContractAddress,
            wallet,
            fetchImpl: config.fetchImpl,
          });
          sendJson(res, 200, access);
        } catch (err) {
          // NEVER return false on RPC/read failure.
          sendJson(res, 503, {
            error: "access_unavailable",
            detail: err instanceof AccessUnavailableError ? err.message : "read_failed",
          });
        }
        return;
      }

      sendJson(res, 404, { error: "not_found" });
    } catch (err) {
      if (err instanceof BadJsonError) {
        sendJson(res, err.message === "payload_too_large" ? 413 : 400, { error: err.message });
        return;
      }
      sendJson(res, 500, {
        error: "internal_error",
        detail: err instanceof Error ? err.message : "unknown",
      });
    }
  });
}
