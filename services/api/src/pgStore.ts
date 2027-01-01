import { randomUUID } from "node:crypto";
import pg from "pg";
import type { GrantStatus, PaymentStatus } from "@grantis-stellar/protocol";
import type { CreateOrderInput, GasUse, ListOrdersFilter, OrderRecord, Travel } from "./store.js";

/**
 * PostgreSQL / Neon OrderStore backed by migrations/001_init.sql + 002_cursors_and_auth.sql.
 * Uses an atomic sequence for `invoice_tag` so concurrent checkouts never collide.
 */
export class PgOrderStore {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 10 });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async nextInvoiceTag(): Promise<bigint> {
    const res = await this.pool.query<{ val: string }>("SELECT nextval('invoice_tag_seq') AS val");
    return BigInt(res.rows[0].val);
  }

  async createOrder(input: CreateOrderInput & { receiptTokenHash?: string }): Promise<OrderRecord> {
    const id = `ord_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const res = await this.pool.query<Record<string, unknown>>(
      `INSERT INTO orders (
        id, order_key, route_hash, offer_id, merchant_handle, buyer_fuji_wallet,
        payout_account_g, invoice_tag, invoice_muxed_m, net_due_evm_units,
        net_due_stellar_units, pass_duration_seconds, expires_at,
        receipt_token_hash, payment_status, grant_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'awaiting_payment','not_ready')
      RETURNING *`,
      [
        id,
        input.orderKey,
        input.routeHash,
        input.offerId,
        input.merchantHandle,
        input.buyerFujiWallet.toLowerCase(),
        input.payoutAccountG,
        input.invoiceTag.toString(),
        input.invoiceMuxedM,
        input.netDueEvmUnits,
        input.netDueStellarUnits,
        input.passDurationSeconds,
        input.expiresAt,
        input.receiptTokenHash ?? null,
      ]
    );
    return mapPgRow(res.rows[0]);
  }

  async getOrderById(id: string): Promise<OrderRecord | null> {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM orders WHERE id = $1",
      [id]
    );
    return res.rows[0] ? mapPgRow(res.rows[0]) : null;
  }

  async listOrders(filter: ListOrdersFilter = {}): Promise<OrderRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter.paymentStatus) {
      params.push(filter.paymentStatus);
      clauses.push(`payment_status = $${params.length}`);
    }
    if (filter.grantStatus) {
      params.push(filter.grantStatus);
      clauses.push(`grant_status = $${params.length}`);
    }
    if (filter.buyerFujiWallet) {
      params.push(filter.buyerFujiWallet.toLowerCase());
      clauses.push(`buyer_fuji_wallet = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const res = await this.pool.query<Record<string, unknown>>(
      `SELECT * FROM orders ${where} ORDER BY created_at DESC`,
      params
    );
    return res.rows.map(mapPgRow);
  }

  async updateOrder(
    id: string,
    patch: Partial<{
      paymentStatus: PaymentStatus;
      fujiBurnTxHash: string | null;
      cctpNonce: string | null;
      cctpMessageHex: string | null;
      cctpAttestationHex: string | null;
      stellarForwardTxHash: string | null;
      stellarLedgerSeq: number | null;
      stellarEventIndex: number | null;
      stellarSettledAmount: string | null;
      settlementRef: string | null;
      paymentReviewReason: string | null;
      grantStatus: GrantStatus;
      stellarApprovalTxHash: string | null;
      axelarCommandId: string | null;
      payloadHash: string | null;
      fujiGrantTxHash: string | null;
      fujiGrantBlock: number | null;
      passGrantedAt: string | null;
      passExpiresAt: string | null;
    }>
  ): Promise<OrderRecord | null> {
    const columnMap: Record<string, string> = {
      paymentStatus: "payment_status",
      fujiBurnTxHash: "fuji_burn_tx_hash",
      cctpNonce: "cctp_nonce",
      cctpMessageHex: "cctp_message_hex",
      cctpAttestationHex: "cctp_attestation_hex",
      stellarForwardTxHash: "stellar_forward_tx_hash",
      stellarLedgerSeq: "stellar_ledger_seq",
      stellarEventIndex: "stellar_event_index",
      stellarSettledAmount: "stellar_settled_amount",
      settlementRef: "settlement_ref",
      paymentReviewReason: "payment_review_reason",
      grantStatus: "grant_status",
      stellarApprovalTxHash: "stellar_approval_tx_hash",
      axelarCommandId: "axelar_command_id",
      payloadHash: "payload_hash",
      fujiGrantTxHash: "fuji_grant_tx_hash",
      fujiGrantBlock: "fuji_grant_block",
      passGrantedAt: "pass_granted_at",
      passExpiresAt: "pass_expires_at",
    };

    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, val] of Object.entries(patch)) {
      if (val === undefined) continue;
      const col = columnMap[key];
      if (!col) continue;
      values.push(val);
      sets.push(`${col} = $${values.length}`);
    }
    if (sets.length === 0) return this.getOrderById(id);

    sets.push("updated_at = NOW()");
    values.push(id);
    const res = await this.pool.query<Record<string, unknown>>(
      `UPDATE orders SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    return res.rows[0] ? mapPgRow(res.rows[0]) : null;
  }

  async deleteOrder(id: string): Promise<void> {
    await this.pool.query("DELETE FROM orders WHERE id = $1", [id]);
  }

  /** Counts one use, unless it would pass a limit. One statement, so two at once can't both slip in. */
  async takeGas(use: GasUse): Promise<boolean> {
    if (use.cost > use.mostSpent || use.mostUses < 1) return false;
    const res = await this.pool.query(
      `INSERT INTO gas_use (day, who, kind, uses, spent)
       VALUES ((NOW() AT TIME ZONE 'utc')::date, $1, $2, 1, $3)
       ON CONFLICT (day, who, kind) DO UPDATE SET
         uses = gas_use.uses + 1,
         spent = gas_use.spent + EXCLUDED.spent
       WHERE gas_use.uses < $4 AND gas_use.spent + EXCLUDED.spent <= $5
       RETURNING uses`,
      [use.who, use.kind, use.cost, use.mostUses, use.mostSpent]
    );
    return res.rows.length > 0;
  }

  /** Yesterday's limits don't matter, so there's no reason to keep who used what. */
  async forgetGas(): Promise<void> {
    await this.pool.query("DELETE FROM gas_use WHERE day < (NOW() AT TIME ZONE 'utc')::date - 30");
    await this.pool.query("DELETE FROM gas_travel WHERE created_at < NOW() - INTERVAL '30 days'");
  }

  async getTravel(chain: string, nonce: string): Promise<string | null> {
    const res = await this.pool.query<{ tx_hash: string }>(
      "SELECT tx_hash FROM gas_travel WHERE chain = $1 AND nonce = $2",
      [chain, nonce]
    );
    return res.rows[0]?.tx_hash ?? null;
  }

  async saveTravel({ chain, nonce, txHash }: Travel): Promise<void> {
    await this.pool.query(
      `INSERT INTO gas_travel (chain, nonce, tx_hash) VALUES ($1, $2, $3)
       ON CONFLICT (chain, nonce) DO UPDATE SET tx_hash = EXCLUDED.tx_hash, created_at = NOW()`,
      [chain, nonce, txHash]
    );
  }

  /** Recent payments that haven't become orders yet, oldest first. */
  async listTravels(): Promise<Travel[]> {
    const res = await this.pool.query<{ chain: string; nonce: string; tx_hash: string }>(
      `SELECT chain, nonce, tx_hash FROM gas_travel
       WHERE order_code IS NULL AND created_at > NOW() - INTERVAL '2 days' ORDER BY created_at LIMIT 20`
    );
    return res.rows.map((r) => ({ chain: r.chain, nonce: r.nonce, txHash: r.tx_hash }));
  }

  async endTravel(chain: string, txHash: string, order: string): Promise<void> {
    await this.pool.query("UPDATE gas_travel SET order_code = $3 WHERE chain = $1 AND tx_hash = $2", [chain, txHash, order]);
  }

  async getCursor(name: string): Promise<{ cursorVal: string | null; ledgerSeq: number | null }> {
    const res = await this.pool.query<{ cursor_val: string | null; ledger_seq: string | null }>(
      "SELECT cursor_val, ledger_seq FROM cursors WHERE name = $1",
      [name]
    );
    if (!res.rows[0]) return { cursorVal: null, ledgerSeq: null };
    return {
      cursorVal: res.rows[0].cursor_val,
      ledgerSeq: res.rows[0].ledger_seq !== null ? Number(res.rows[0].ledger_seq) : null,
    };
  }

  async saveCursor(name: string, cursorVal: string | null, ledgerSeq: number | null): Promise<void> {
    await this.pool.query(
      `INSERT INTO cursors (name, cursor_val, ledger_seq, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (name) DO UPDATE SET
         cursor_val = EXCLUDED.cursor_val,
         ledger_seq = EXCLUDED.ledger_seq,
         updated_at = NOW()`,
      [name, cursorVal, ledgerSeq]
    );
  }

  async listMerchants(): Promise<
    Array<{
      handle: string;
      activeVersion: number;
      payoutAccountG: string;
      routerContractId: string;
      passContractAddress: string;
      netDueEvmUnits: string;
      netDueStellarUnits: string;
    }>
  > {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM merchants WHERE status = 'active' ORDER BY handle ASC"
    );
    return res.rows.map((r) => ({
      handle: String(r.handle),
      activeVersion: Number(r.active_version),
      payoutAccountG: String(r.payout_account_g),
      routerContractId: String(r.router_contract_id),
      passContractAddress: String(r.pass_contract_address),
      netDueEvmUnits: String(r.default_price_evm),
      netDueStellarUnits: String(r.default_price_stellar),
    }));
  }

  async upsertMerchantVersion(params: {
    handle: string;
    payoutAccountG: string;
    routerContractId: string;
    passContractAddress: string;
    netDueEvmUnits?: string;
    netDueStellarUnits?: string;
    updatedBy: string;
  }): Promise<{ handle: string; version: number }> {
    const handle = params.handle.startsWith("@")
      ? params.handle.toLowerCase()
      : `@${params.handle.toLowerCase()}`;
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query<{ active_version: number }>(
        "SELECT active_version FROM merchants WHERE handle = $1 FOR UPDATE",
        [handle]
      );
      const nextVersion = existing.rows[0] ? Number(existing.rows[0].active_version) + 1 : 1;

      await client.query(
        `INSERT INTO merchants (
          handle, active_version, payout_account_g, router_contract_id,
          pass_contract_address, default_price_evm, default_price_stellar, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
        ON CONFLICT (handle) DO UPDATE SET
          active_version = EXCLUDED.active_version,
          payout_account_g = EXCLUDED.payout_account_g,
          router_contract_id = EXCLUDED.router_contract_id,
          pass_contract_address = EXCLUDED.pass_contract_address,
          default_price_evm = EXCLUDED.default_price_evm,
          default_price_stellar = EXCLUDED.default_price_stellar,
          updated_at = NOW()`,
        [
          handle,
          nextVersion,
          params.payoutAccountG,
          params.routerContractId,
          params.passContractAddress,
          params.netDueEvmUnits ?? "10000000",
          params.netDueStellarUnits ?? "100000000",
        ]
      );

      await client.query(
        `INSERT INTO merchant_versions (
          handle, version, payout_account_g, router_contract_id, pass_contract_address, updated_by
        ) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          handle,
          nextVersion,
          params.payoutAccountG,
          params.routerContractId,
          params.passContractAddress,
          params.updatedBy,
        ]
      );

      await client.query("COMMIT");
      return { handle, version: nextVersion };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteMerchant(handle: string): Promise<void> {
    const normalized = handle.startsWith("@") ? handle.toLowerCase() : `@${handle.toLowerCase()}`;
    await this.pool.query("DELETE FROM merchant_versions WHERE handle = $1", [normalized]);
    await this.pool.query("DELETE FROM merchants WHERE handle = $1", [normalized]);
  }

  async disableMerchant(handle: string): Promise<{ handle: string; status: string }> {
    const normalized = handle.startsWith("@") ? handle.toLowerCase() : `@${handle.toLowerCase()}`;
    const res = await this.pool.query<{ handle: string; status: string }>(
      "UPDATE merchants SET status = 'disabled', updated_at = NOW() WHERE handle = $1 RETURNING handle, status",
      [normalized]
    );
    if (!res.rows[0]) {
      throw new Error(`merchant_not_found: ${normalized}`);
    }
    return res.rows[0];
  }

  async getMerchantByHandle(handle: string): Promise<{
    handle: string;
    status: string;
    activeVersion: number;
    payoutAccountG: string;
    routerContractId: string;
    passContractAddress: string;
    netDueEvmUnits: string;
    netDueStellarUnits: string;
  } | null> {
    const normalized = handle.startsWith("@") ? handle.toLowerCase() : `@${handle.toLowerCase()}`;
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM merchants WHERE handle = $1",
      [normalized]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      handle: String(r.handle),
      status: String(r.status),
      activeVersion: Number(r.active_version),
      payoutAccountG: String(r.payout_account_g),
      routerContractId: String(r.router_contract_id),
      passContractAddress: String(r.pass_contract_address),
      netDueEvmUnits: String(r.default_price_evm),
      netDueStellarUnits: String(r.default_price_stellar),
    };
  }

  async createDelegationPolicy(params: {
    policyId: string;
    merchantHandle: string;
    allowedRouteHash: string;
    allowedDurationSeconds: number;
    dailyGrantCap: number;
    expiresAt: string;
    createdBy: string;
  }) {
    const handle = params.merchantHandle.startsWith("@")
      ? params.merchantHandle.toLowerCase()
      : `@${params.merchantHandle.toLowerCase()}`;
    const res = await this.pool.query<Record<string, unknown>>(
      `INSERT INTO delegation_policies (
        policy_id, merchant_handle, allowed_route_hash, allowed_duration_secs,
        daily_grant_cap, expires_at, revoked, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7)
      RETURNING *`,
      [
        params.policyId,
        handle,
        params.allowedRouteHash,
        params.allowedDurationSeconds,
        params.dailyGrantCap,
        params.expiresAt,
        params.createdBy,
      ]
    );
    const r = res.rows[0];
    return {
      policyId: String(r.policy_id),
      merchantHandle: String(r.merchant_handle),
      allowedRouteHash: String(r.allowed_route_hash),
      allowedDurationSeconds: Number(r.allowed_duration_secs),
      dailyGrantCap: Number(r.daily_grant_cap),
      expiresAt: new Date(String(r.expires_at)).toISOString(),
      revoked: Boolean(r.revoked),
      createdBy: String(r.created_by),
    };
  }

  async listDelegationPolicies(merchantHandle?: string) {
    const res = merchantHandle
      ? await this.pool.query<Record<string, unknown>>(
          "SELECT * FROM delegation_policies WHERE merchant_handle = $1 ORDER BY created_at DESC",
          [merchantHandle.startsWith("@") ? merchantHandle.toLowerCase() : `@${merchantHandle.toLowerCase()}`]
        )
      : await this.pool.query<Record<string, unknown>>(
          "SELECT * FROM delegation_policies ORDER BY created_at DESC"
        );
    return res.rows.map((r) => ({
      policyId: String(r.policy_id),
      merchantHandle: String(r.merchant_handle),
      allowedRouteHash: String(r.allowed_route_hash),
      allowedDurationSeconds: Number(r.allowed_duration_secs),
      dailyGrantCap: Number(r.daily_grant_cap),
      expiresAt: new Date(String(r.expires_at)).toISOString(),
      revoked: Boolean(r.revoked),
      createdBy: String(r.created_by),
    }));
  }

  async revokeDelegationPolicy(policyId: string) {
    const res = await this.pool.query<{ policy_id: string; revoked: boolean }>(
      "UPDATE delegation_policies SET revoked = TRUE WHERE policy_id = $1 RETURNING policy_id, revoked",
      [policyId]
    );
    if (!res.rows[0]) throw new Error(`policy_not_found: ${policyId}`);
    return { policyId: res.rows[0].policy_id, revoked: res.rows[0].revoked };
  }

  async recordGrantAttempt(params: {
    attemptId: string;
    orderId: string;
    policyId?: string | null;
    mode: "passkey" | "delegation";
    status: "submitted" | "delivered" | "failed" | "rejected";
    stellarTxHash?: string | null;
    fujiTxHash?: string | null;
    errorReason?: string | null;
  }) {
    await this.pool.query(
      `INSERT INTO grant_attempts (
        attempt_id, order_id, policy_id, mode, status, stellar_tx_hash, fuji_tx_hash, error_reason
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        params.attemptId,
        params.orderId,
        params.policyId ?? null,
        params.mode,
        params.status,
        params.stellarTxHash ?? null,
        params.fujiTxHash ?? null,
        params.errorReason ?? null,
      ]
    );
  }

  async listGrantAttempts(orderId: string) {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM grant_attempts WHERE order_id = $1 ORDER BY created_at DESC",
      [orderId]
    );
    return res.rows.map((r) => ({
      attemptId: String(r.attempt_id),
      orderId: String(r.order_id),
      policyId: r.policy_id ? String(r.policy_id) : null,
      mode: String(r.mode),
      status: String(r.status),
      stellarTxHash: r.stellar_tx_hash ? String(r.stellar_tx_hash) : null,
      fujiTxHash: r.fuji_tx_hash ? String(r.fuji_tx_hash) : null,
      errorReason: r.error_reason ? String(r.error_reason) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async saveBuyerSession(params: {
    tokenHash: string;
    wallet: `0x${string}`;
    expiresAt: string;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO buyer_sessions (token_hash, wallet, expires_at)
       VALUES ($1,$2,$3)
       ON CONFLICT (token_hash) DO UPDATE SET
         wallet = EXCLUDED.wallet,
         expires_at = EXCLUDED.expires_at`,
      [params.tokenHash, params.wallet.toLowerCase(), params.expiresAt]
    );
  }

  async getBuyerSession(tokenHash: string): Promise<`0x${string}` | null> {
    const res = await this.pool.query<{ wallet: string }>(
      "SELECT wallet FROM buyer_sessions WHERE token_hash = $1 AND expires_at > NOW()",
      [tokenHash]
    );
    return res.rows[0] ? (res.rows[0].wallet.toLowerCase() as `0x${string}`) : null;
  }

  async deleteBuyerSession(tokenHash: string): Promise<void> {
    await this.pool.query("DELETE FROM buyer_sessions WHERE token_hash = $1", [tokenHash]);
  }

  async revokeCredential(credentialId: string, merchantHandle: string): Promise<void> {
    const handle = merchantHandle.startsWith("@")
      ? merchantHandle.toLowerCase()
      : `@${merchantHandle.toLowerCase()}`;
    await this.pool.query(
      `INSERT INTO revoked_credentials (credential_id, merchant_handle)
       VALUES ($1,$2)
       ON CONFLICT (credential_id) DO NOTHING`,
      [credentialId, handle]
    );
  }

  async isCredentialRevoked(credentialId: string): Promise<boolean> {
    const res = await this.pool.query<{ credential_id: string }>(
      "SELECT credential_id FROM revoked_credentials WHERE credential_id = $1",
      [credentialId]
    );
    return res.rows.length > 0;
  }

  async createOrderPayout(params: {
    payoutId: string;
    orderId: string;
    recipientRole: string;
    recipientG: string;
    amountUnits: string;
  }) {
    const res = await this.pool.query<Record<string, unknown>>(
      `INSERT INTO order_payouts (payout_id, order_id, recipient_role, recipient_g, amount_units, status)
       VALUES ($1,$2,$3,$4,$5,'pending_approval')
       ON CONFLICT (order_id, recipient_g) DO UPDATE SET updated_at = order_payouts.updated_at
       RETURNING *`,
      [params.payoutId, params.orderId, params.recipientRole, params.recipientG, params.amountUnits]
    );
    const r = res.rows[0];
    return {
      payoutId: String(r.payout_id),
      orderId: String(r.order_id),
      recipientRole: String(r.recipient_role),
      recipientG: String(r.recipient_g),
      amountUnits: String(r.amount_units),
      status: String(r.status) as "pending_approval" | "sent" | "failed",
      stellarTxHash: r.stellar_tx_hash ? String(r.stellar_tx_hash) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  async listOrderPayouts(orderId: string) {
    const res = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM order_payouts WHERE order_id = $1 ORDER BY created_at ASC",
      [orderId]
    );
    return res.rows.map((r) => ({
      payoutId: String(r.payout_id),
      orderId: String(r.order_id),
      recipientRole: String(r.recipient_role),
      recipientG: String(r.recipient_g),
      amountUnits: String(r.amount_units),
      status: String(r.status) as "pending_approval" | "sent" | "failed",
      stellarTxHash: r.stellar_tx_hash ? String(r.stellar_tx_hash) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async confirmOrderPayout(params: {
    payoutId: string;
    orderId: string;
    stellarTxHash: string;
  }): Promise<{ ok: true; payout: Awaited<ReturnType<PgOrderStore["listOrderPayouts"]>>[number]; idempotentReplay: boolean } | { ok: false; error: string }> {
    const existing = await this.pool.query<Record<string, unknown>>(
      "SELECT * FROM order_payouts WHERE payout_id = $1 AND order_id = $2",
      [params.payoutId, params.orderId]
    );
    const row = existing.rows[0];
    if (!row) return { ok: false, error: "payout_not_found" };
    if (row.stellar_tx_hash) {
      const same = String(row.stellar_tx_hash).toLowerCase() === params.stellarTxHash.toLowerCase();
      if (!same) return { ok: false, error: "conflicting_payout_tx" };
      return {
        ok: true,
        idempotentReplay: true,
        payout: {
          payoutId: String(row.payout_id),
          orderId: String(row.order_id),
          recipientRole: String(row.recipient_role),
          recipientG: String(row.recipient_g),
          amountUnits: String(row.amount_units),
          status: String(row.status) as "pending_approval" | "sent" | "failed",
          stellarTxHash: String(row.stellar_tx_hash),
          createdAt: new Date(String(row.created_at)).toISOString(),
        },
      };
    }
    const upd = await this.pool.query<Record<string, unknown>>(
      `UPDATE order_payouts
       SET status = 'sent', stellar_tx_hash = $1, updated_at = NOW()
       WHERE payout_id = $2 AND order_id = $3
       RETURNING *`,
      [params.stellarTxHash.toLowerCase(), params.payoutId, params.orderId]
    );
    const r = upd.rows[0];
    return {
      ok: true,
      idempotentReplay: false,
      payout: {
        payoutId: String(r.payout_id),
        orderId: String(r.order_id),
        recipientRole: String(r.recipient_role),
        recipientG: String(r.recipient_g),
        amountUnits: String(r.amount_units),
        status: String(r.status) as "pending_approval" | "sent" | "failed",
        stellarTxHash: String(r.stellar_tx_hash),
        createdAt: new Date(String(r.created_at)).toISOString(),
      },
    };
  }

  async createPayoutRule(params: {
    ruleId: string;
    merchantHandle: string;
    recipientG: string;
    amountPerOrderUnits: string;
    dailyCapUnits: string;
    expiresAt: string;
  }) {
    const handle = params.merchantHandle.startsWith("@")
      ? params.merchantHandle.toLowerCase()
      : `@${params.merchantHandle.toLowerCase()}`;
    const res = await this.pool.query<Record<string, unknown>>(
      `INSERT INTO payout_rules (rule_id, merchant_handle, recipient_g, amount_per_order_units, daily_cap_units, expires_at, revoked)
       VALUES ($1,$2,$3,$4,$5,$6,FALSE)
       RETURNING *`,
      [
        params.ruleId,
        handle,
        params.recipientG,
        params.amountPerOrderUnits,
        params.dailyCapUnits,
        params.expiresAt,
      ]
    );
    const r = res.rows[0];
    return {
      ruleId: String(r.rule_id),
      merchantHandle: String(r.merchant_handle),
      recipientG: String(r.recipient_g),
      amountPerOrderUnits: String(r.amount_per_order_units),
      dailyCapUnits: String(r.daily_cap_units),
      expiresAt: new Date(String(r.expires_at)).toISOString(),
      revoked: Boolean(r.revoked),
    };
  }

  async revokePayoutRule(ruleId: string) {
    const res = await this.pool.query<{ rule_id: string; revoked: boolean }>(
      "UPDATE payout_rules SET revoked = TRUE WHERE rule_id = $1 RETURNING rule_id, revoked",
      [ruleId]
    );
    if (!res.rows[0]) throw new Error(`rule_not_found: ${ruleId}`);
    return { ruleId: res.rows[0].rule_id, revoked: res.rows[0].revoked };
  }

  /**
   * Atomically checks rule revocation, expiry, exact per-order amount, and daily cap
   * under a row lock (SELECT ... FOR UPDATE). Stops the 11th sale for manual approval.
   */
  async evaluateAndReservePayoutRule(params: {
    ruleId: string;
    orderId: string;
    amountUnits: string;
    executionId: string;
    expectedMerchantHandle?: string;
    dayBucket?: string;
    nowIso?: string;
  }): Promise<
    | {
        allowed: true;
        idempotentReplay: boolean;
        executionId: string;
        spentTodayUnits: string;
        remainingDailyUnits: string;
      }
    | {
        allowed: false;
        reason:
          | "rule_not_found"
          | "merchant_mismatch"
          | "rule_revoked"
          | "rule_expired"
          | "amount_mismatch"
          | "daily_cap_exceeded";
        action: "manual_approval";
        spentTodayUnits?: string;
        remainingDailyUnits?: string;
      }
  > {
    const now = params.nowIso ? new Date(params.nowIso) : new Date();
    const dayBucket = params.dayBucket ?? now.toISOString().slice(0, 10);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const ruleRes = await client.query<Record<string, unknown>>(
        "SELECT * FROM payout_rules WHERE rule_id = $1 FOR UPDATE",
        [params.ruleId]
      );
      const rule = ruleRes.rows[0];
      if (!rule) {
        await client.query("ROLLBACK");
        return { allowed: false, reason: "rule_not_found", action: "manual_approval" };
      }
      if (params.expectedMerchantHandle) {
        const expected = params.expectedMerchantHandle.startsWith("@")
          ? params.expectedMerchantHandle.toLowerCase()
          : `@${params.expectedMerchantHandle.toLowerCase()}`;
        if (String(rule.merchant_handle).toLowerCase() !== expected) {
          await client.query("ROLLBACK");
          return { allowed: false, reason: "merchant_mismatch", action: "manual_approval" };
        }
      }
      if (Boolean(rule.revoked)) {
        await client.query("ROLLBACK");
        return { allowed: false, reason: "rule_revoked", action: "manual_approval" };
      }
      if (now.getTime() > new Date(String(rule.expires_at)).getTime()) {
        await client.query("ROLLBACK");
        return { allowed: false, reason: "rule_expired", action: "manual_approval" };
      }
      const perOrder = BigInt(String(rule.amount_per_order_units));
      const dailyCap = BigInt(String(rule.daily_cap_units));
      const requested = BigInt(params.amountUnits);
      if (requested !== perOrder) {
        await client.query("ROLLBACK");
        return { allowed: false, reason: "amount_mismatch", action: "manual_approval" };
      }

      // Idempotent retry for the same (rule_id, order_id)
      const prevRes = await client.query<Record<string, unknown>>(
        "SELECT * FROM payout_rule_executions WHERE rule_id = $1 AND order_id = $2",
        [params.ruleId, params.orderId]
      );
      const sumRes = await client.query<{ total: string | null }>(
        "SELECT SUM(CAST(amount_units AS NUMERIC))::TEXT AS total FROM payout_rule_executions WHERE rule_id = $1 AND day_bucket = $2 AND status <> 'failed'",
        [params.ruleId, dayBucket]
      );
      const spent = BigInt(sumRes.rows[0]?.total ?? "0");

      if (prevRes.rows[0]) {
        await client.query("COMMIT");
        return {
          allowed: true,
          idempotentReplay: true,
          executionId: String(prevRes.rows[0].execution_id),
          spentTodayUnits: spent.toString(),
          remainingDailyUnits: (dailyCap > spent ? dailyCap - spent : 0n).toString(),
        };
      }

      if (spent + requested > dailyCap) {
        await client.query("ROLLBACK");
        return {
          allowed: false,
          reason: "daily_cap_exceeded",
          action: "manual_approval",
          spentTodayUnits: spent.toString(),
          remainingDailyUnits: (dailyCap > spent ? dailyCap - spent : 0n).toString(),
        };
      }

      await client.query(
        `INSERT INTO payout_rule_executions (execution_id, rule_id, order_id, day_bucket, amount_units, status)
         VALUES ($1,$2,$3,$4,$5,'reserved')`,
        [params.executionId, params.ruleId, params.orderId, dayBucket, requested.toString()]
      );
      const newSpent = spent + requested;
      await client.query("COMMIT");
      return {
        allowed: true,
        idempotentReplay: false,
        executionId: params.executionId,
        spentTodayUnits: newSpent.toString(),
        remainingDailyUnits: (dailyCap > newSpent ? dailyCap - newSpent : 0n).toString(),
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  // ---- V8: Standby Seats (one active offer per vacancy, zero funds held while waiting) ----
  async issueStandbyOffer(params: {
    offerId: string;
    cohortId: string;
    vacancyId: string;
    recipientAddress: string;
    expiresAt: string;
    nowIso?: string;
  }) {
    const now = params.nowIso ?? new Date().toISOString();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "UPDATE standby_offers SET status = 'expired', resolved_at = $2 WHERE vacancy_id = $1 AND status = 'offered' AND expires_at <= $2",
        [params.vacancyId, now]
      );
      const res = await client.query<Record<string, unknown>>(
        `INSERT INTO standby_offers (offer_id, cohort_id, vacancy_id, recipient_address, status, expires_at)
         VALUES ($1,$2,$3,$4,'offered',$5) RETURNING *`,
        [params.offerId, params.cohortId, params.vacancyId, params.recipientAddress, params.expiresAt]
      );
      await client.query("COMMIT");
      return res.rows[0];
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async acceptStandbyOffer(params: { offerId: string; fundingTxHash: string; nowIso?: string }) {
    const now = params.nowIso ? new Date(params.nowIso) : new Date();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query<Record<string, unknown>>(
        "SELECT * FROM standby_offers WHERE offer_id = $1 FOR UPDATE",
        [params.offerId]
      );
      const row = r.rows[0];
      if (!row) {
        await client.query("ROLLBACK");
        return { accepted: false as const, reason: "offer_not_found" };
      }
      if (row.status === "accepted") {
        await client.query("COMMIT");
        return { accepted: true as const, idempotentReplay: true, offer: row };
      }
      if (row.status !== "offered" || now.getTime() > new Date(String(row.expires_at)).getTime()) {
        await client.query(
          "UPDATE standby_offers SET status = 'expired', resolved_at = $2 WHERE offer_id = $1 AND status = 'offered'",
          [params.offerId, now.toISOString()]
        );
        await client.query("COMMIT");
        return { accepted: false as const, reason: "offer_expired" };
      }
      const upd = await client.query<Record<string, unknown>>(
        `UPDATE standby_offers SET status = 'accepted', funding_tx_hash = $2, resolved_at = $3
         WHERE offer_id = $1 RETURNING *`,
        [params.offerId, params.fundingTxHash, now.toISOString()]
      );
      await client.query("COMMIT");
      return { accepted: true as const, idempotentReplay: false, offer: upd.rows[0] };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  // ---- V9: New Date, Your Choice (one agreed outcome: moved OR refunded, never both) ----
  async createRescheduleProposal(params: {
    proposalId: string;
    orderId: string;
    oldDate: string;
    newDate: string;
    responseDeadline: string;
    refundTerms: string;
  }) {
    const res = await this.pool.query<Record<string, unknown>>(
      `INSERT INTO reschedule_proposals (proposal_id, order_id, old_date, new_date, response_deadline, refund_terms, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING *`,
      [
        params.proposalId,
        params.orderId,
        params.oldDate,
        params.newDate,
        params.responseDeadline,
        params.refundTerms,
      ]
    );
    return res.rows[0];
  }

  async resolveRescheduleProposal(params: {
    proposalId: string;
    choice?: "move" | "refund";
    nowIso?: string;
  }) {
    const now = params.nowIso ? new Date(params.nowIso) : new Date();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query<Record<string, unknown>>(
        "SELECT * FROM reschedule_proposals WHERE proposal_id = $1 FOR UPDATE",
        [params.proposalId]
      );
      const row = r.rows[0];
      if (!row) {
        await client.query("ROLLBACK");
        return { resolved: false as const, reason: "proposal_not_found" };
      }
      if (row.status !== "pending") {
        await client.query("COMMIT");
        return { resolved: true as const, idempotentReplay: true, status: String(row.status), proposal: row };
      }
      const pastDeadline = now.getTime() > new Date(String(row.response_deadline)).getTime();
      const finalStatus = pastDeadline
        ? "refunded"
        : params.choice === "move"
          ? "moved"
          : "refunded";
      const reason = pastDeadline
        ? "no_reply_past_deadline"
        : params.choice === "move"
          ? "attendee_accepted_new_date"
          : "attendee_declined_refund";
      const upd = await client.query<Record<string, unknown>>(
        `UPDATE reschedule_proposals SET status = $2, response_reason = $3, resolved_at = $4
         WHERE proposal_id = $1 RETURNING *`,
        [params.proposalId, finalStatus, reason, now.toISOString()]
      );
      await client.query("COMMIT");
      return { resolved: true as const, idempotentReplay: false, status: finalStatus, reason, proposal: upd.rows[0] };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  // ---- V10: Round Statement (read-only accounting, zero guessing) ----
  async recordRoundLedgerEvent(params: {
    eventId: string;
    roundId: string;
    eventType:
      | "opening_fund"
      | "sponsor_reserve"
      | "sponsor_spend"
      | "sponsor_release_available"
      | "sponsor_withdraw"
      | "student_payment"
      | "student_refund";
    amountUnits: string;
    ledgerSequence?: number | null;
    txHash?: string | null;
    poReference?: string | null;
  }) {
    await this.pool.query(
      `INSERT INTO round_ledger_events (event_id, round_id, event_type, amount_units, ledger_sequence, tx_hash, po_reference)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (event_id) DO NOTHING`,
      [
        params.eventId,
        params.roundId,
        params.eventType,
        params.amountUnits,
        params.ledgerSequence ?? null,
        params.txHash ?? null,
        params.poReference ?? null,
      ]
    );
  }

  async getRoundStatement(roundId: string) {
    const res = await this.pool.query<{
      event_type: string;
      amount_units: string;
      ledger_sequence: string | null;
    }>(
      "SELECT event_type, amount_units, ledger_sequence FROM round_ledger_events WHERE round_id = $1 ORDER BY created_at ASC",
      [roundId]
    );

    let opening = 0n;
    let available = 0n;
    let reserved = 0n;
    let spent = 0n;
    let returned = 0n;
    let studentNet = 0n;
    let lastConfirmedLedger: number | null = null;

    for (const row of res.rows) {
      const amt = BigInt(row.amount_units);
      if (row.ledger_sequence !== null) {
        const seq = Number(row.ledger_sequence);
        if (lastConfirmedLedger === null || seq > lastConfirmedLedger) {
          lastConfirmedLedger = seq;
        }
      }
      switch (row.event_type) {
        case "opening_fund":
          opening += amt;
          available += amt;
          break;
        case "sponsor_reserve":
          available -= amt;
          reserved += amt;
          break;
        case "sponsor_spend":
          reserved -= amt;
          spent += amt;
          break;
        case "sponsor_release_available":
          reserved -= amt;
          available += amt;
          break;
        case "sponsor_withdraw":
          available -= amt;
          returned += amt;
          break;
        case "student_payment":
          studentNet += amt;
          break;
        case "student_refund":
          studentNet -= amt;
          break;
      }
    }

    const unexplained = opening - (available + reserved + spent + returned);
    return {
      roundId,
      openingBudgetUnits: opening.toString(),
      availableUnits: available.toString(),
      reservedUnits: reserved.toString(),
      spentUnits: spent.toString(),
      returnedUnits: returned.toString(),
      unexplainedBalanceUnits: unexplained.toString(),
      studentContributionsNetUnits: studentNet.toString(),
      lastConfirmedLedger,
      eventCount: res.rows.length,
    };
  }
}

function mapPgRow(row: Record<string, unknown>): OrderRecord {
  return {
    id: String(row.id),
    orderKey: String(row.order_key) as `0x${string}`,
    routeHash: String(row.route_hash) as `0x${string}`,
    offerId: String(row.offer_id),
    merchantHandle: String(row.merchant_handle),
    buyerFujiWallet: String(row.buyer_fuji_wallet) as `0x${string}`,
    payoutAccountG: String(row.payout_account_g),
    invoiceTag: String(row.invoice_tag),
    invoiceMuxedM: String(row.invoice_muxed_m),
    netDueEvmUnits: String(row.net_due_evm_units),
    netDueStellarUnits: String(row.net_due_stellar_units),
    passDurationSeconds: Number(row.pass_duration_seconds),
    expiresAt: new Date(String(row.expires_at)).toISOString(),

    paymentStatus: String(row.payment_status) as PaymentStatus,
    fujiBurnTxHash: row.fuji_burn_tx_hash ? String(row.fuji_burn_tx_hash) : null,
    cctpNonce: row.cctp_nonce ? String(row.cctp_nonce) : null,
    cctpMessageHex: row.cctp_message_hex ? String(row.cctp_message_hex) : null,
    cctpAttestationHex: row.cctp_attestation_hex ? String(row.cctp_attestation_hex) : null,
    stellarForwardTxHash: row.stellar_forward_tx_hash ? String(row.stellar_forward_tx_hash) : null,
    stellarLedgerSeq:
      row.stellar_ledger_seq !== null && row.stellar_ledger_seq !== undefined
        ? Number(row.stellar_ledger_seq)
        : null,
    stellarEventIndex:
      row.stellar_event_index !== null && row.stellar_event_index !== undefined
        ? Number(row.stellar_event_index)
        : null,
    stellarSettledAmount: row.stellar_settled_amount ? String(row.stellar_settled_amount) : null,
    settlementRef: row.settlement_ref ? (String(row.settlement_ref) as `0x${string}`) : null,
    paymentReviewReason: row.payment_review_reason ? String(row.payment_review_reason) : null,

    grantStatus: String(row.grant_status) as GrantStatus,
    stellarApprovalTxHash: row.stellar_approval_tx_hash
      ? String(row.stellar_approval_tx_hash)
      : null,
    axelarCommandId: row.axelar_command_id ? String(row.axelar_command_id) : null,
    payloadHash: row.payload_hash ? String(row.payload_hash) : null,
    fujiGrantTxHash: row.fuji_grant_tx_hash ? String(row.fuji_grant_tx_hash) : null,
    fujiGrantBlock:
      row.fuji_grant_block !== null && row.fuji_grant_block !== undefined
        ? Number(row.fuji_grant_block)
        : null,
    passGrantedAt: row.pass_granted_at ? new Date(String(row.pass_granted_at)).toISOString() : null,
    passExpiresAt: row.pass_expires_at ? new Date(String(row.pass_expires_at)).toISOString() : null,

    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}
