import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { GrantStatus, PaymentStatus } from "@grantis-stellar/protocol";

export interface OrderRecord {
  id: string;
  orderKey: `0x${string}`;
  routeHash: `0x${string}`;
  offerId: string;
  merchantHandle: string;
  buyerFujiWallet: `0x${string}`;
  payoutAccountG: string;
  invoiceTag: string;
  invoiceMuxedM: string;
  netDueEvmUnits: string;
  netDueStellarUnits: string;
  passDurationSeconds: number;
  expiresAt: string;

  paymentStatus: PaymentStatus;
  fujiBurnTxHash: string | null;
  cctpNonce: string | null;
  cctpMessageHex: string | null;
  cctpAttestationHex: string | null;
  stellarForwardTxHash: string | null;
  stellarLedgerSeq: number | null;
  stellarEventIndex: number | null;
  stellarSettledAmount: string | null;
  settlementRef: `0x${string}` | null;
  paymentReviewReason: string | null;

  grantStatus: GrantStatus;
  stellarApprovalTxHash: string | null;
  axelarCommandId: string | null;
  payloadHash: string | null;
  fujiGrantTxHash: string | null;
  fujiGrantBlock: number | null;
  passGrantedAt: string | null;
  passExpiresAt: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderInput {
  orderKey: `0x${string}`;
  routeHash: `0x${string}`;
  offerId: string;
  merchantHandle: string;
  buyerFujiWallet: `0x${string}`;
  payoutAccountG: string;
  invoiceTag: bigint;
  invoiceMuxedM: string;
  netDueEvmUnits: string;
  netDueStellarUnits: string;
  passDurationSeconds: number;
  expiresAt: string;
}

export interface ListOrdersFilter {
  paymentStatus?: PaymentStatus;
  grantStatus?: GrantStatus;
  buyerFujiWallet?: string;
}

/** One thing the gas wallet is asked to pay for, and the most it may do in a day. */
export interface GasUse {
  who: string;
  kind: "stellar" | "refund" | "pay" | "open";
  cost: number;
  mostUses: number;
  mostSpent: number;
}

/** A signed payment we sent, until it becomes an order on Stellar. */
export interface Travel {
  chain: string;
  nonce: string;
  txHash: string;
}

export class OrderStore {
  private readonly db: DatabaseSync;

  constructor(dbPath = ":memory:") {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS gas_use (
        day TEXT NOT NULL,
        who TEXT NOT NULL,
        kind TEXT NOT NULL,
        uses INTEGER NOT NULL,
        spent INTEGER NOT NULL,
        PRIMARY KEY (day, who, kind)
      );

      CREATE TABLE IF NOT EXISTS gas_travel (
        chain TEXT NOT NULL,
        nonce TEXT NOT NULL,
        tx_hash TEXT NOT NULL,
        order_code TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (chain, nonce)
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_key TEXT NOT NULL UNIQUE,
        route_hash TEXT NOT NULL,
        offer_id TEXT NOT NULL,
        merchant_handle TEXT NOT NULL,
        buyer_fuji_wallet TEXT NOT NULL,
        payout_account_g TEXT NOT NULL,
        invoice_tag INTEGER NOT NULL UNIQUE,
        invoice_muxed_m TEXT NOT NULL UNIQUE,
        net_due_evm_units TEXT NOT NULL,
        net_due_stellar_units TEXT NOT NULL,
        pass_duration_seconds INTEGER NOT NULL,
        expires_at TEXT NOT NULL,

        payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
        fuji_burn_tx_hash TEXT,
        cctp_nonce TEXT,
        cctp_message_hex TEXT,
        cctp_attestation_hex TEXT,
        stellar_forward_tx_hash TEXT,
        stellar_ledger_seq INTEGER,
        stellar_event_index INTEGER,
        stellar_settled_amount TEXT,
        settlement_ref TEXT,
        payment_review_reason TEXT,

        grant_status TEXT NOT NULL DEFAULT 'not_ready',
        stellar_approval_tx_hash TEXT,
        axelar_command_id TEXT,
        payload_hash TEXT,
        fuji_grant_tx_hash TEXT,
        fuji_grant_block INTEGER,
        pass_granted_at TEXT,
        pass_expires_at TEXT,

        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_orders_buyer_wallet ON orders (buyer_fuji_wallet);
      CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (payment_status);
      CREATE INDEX IF NOT EXISTS idx_orders_grant_status ON orders (grant_status);
    `);
  }

  close(): void {
    this.db.close();
  }

  /** Counts one use, unless it would pass a limit. */
  takeGas(use: GasUse): boolean {
    if (use.cost > use.mostSpent || use.mostUses < 1) return false;
    const taken = this.db
      .prepare(
        `INSERT INTO gas_use (day, who, kind, uses, spent) VALUES (date('now'), ?, ?, 1, ?)
         ON CONFLICT (day, who, kind) DO UPDATE SET uses = uses + 1, spent = spent + excluded.spent
         WHERE uses < ? AND spent + excluded.spent <= ? RETURNING uses`
      )
      .get(use.who, use.kind, use.cost, use.mostUses, use.mostSpent);
    return taken !== undefined;
  }

  forgetGas(): void {
    this.db.exec("DELETE FROM gas_use WHERE day < date('now', '-30 days')");
    this.db.exec("DELETE FROM gas_travel WHERE created_at < datetime('now', '-30 days')");
  }

  getTravel(chain: string, nonce: string): string | null {
    const row = this.db.prepare("SELECT tx_hash FROM gas_travel WHERE chain = ? AND nonce = ?").get(chain, nonce);
    return row ? String(row.tx_hash) : null;
  }

  saveTravel({ chain, nonce, txHash }: Travel): void {
    this.db
      .prepare(
        `INSERT INTO gas_travel (chain, nonce, tx_hash) VALUES (?, ?, ?)
         ON CONFLICT (chain, nonce) DO UPDATE SET tx_hash = excluded.tx_hash, created_at = datetime('now')`
      )
      .run(chain, nonce, txHash);
  }

  /** Recent payments that haven't become orders yet, oldest first. */
  listTravels(): Travel[] {
    return this.db
      .prepare(
        `SELECT chain, nonce, tx_hash AS txHash FROM gas_travel
         WHERE order_code IS NULL AND created_at > datetime('now', '-2 days') ORDER BY created_at LIMIT 20`
      )
      .all() as unknown as Travel[];
  }

  endTravel(chain: string, txHash: string, order: string): void {
    this.db.prepare("UPDATE gas_travel SET order_code = ? WHERE chain = ? AND tx_hash = ?").run(order, chain, txHash);
  }

  nextInvoiceTag(): bigint {
    const row = this.db
      .prepare("SELECT value FROM meta WHERE key = 'next_invoice_tag'")
      .get() as { value: string } | undefined;
    const current = row ? BigInt(row.value) : 1n;
    this.db
      .prepare(
        "INSERT INTO meta (key, value) VALUES ('next_invoice_tag', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run((current + 1n).toString());
    return current;
  }

  createOrder(input: CreateOrderInput): OrderRecord {
    const id = `ord_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO orders (
          id, order_key, route_hash, offer_id, merchant_handle, buyer_fuji_wallet,
          payout_account_g, invoice_tag, invoice_muxed_m, net_due_evm_units,
          net_due_stellar_units, pass_duration_seconds, expires_at,
          payment_status, grant_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', 'not_ready', ?, ?)`
      )
      .run(
        id,
        input.orderKey,
        input.routeHash,
        input.offerId,
        input.merchantHandle,
        input.buyerFujiWallet.toLowerCase(),
        input.payoutAccountG,
        Number(input.invoiceTag),
        input.invoiceMuxedM,
        input.netDueEvmUnits,
        input.netDueStellarUnits,
        input.passDurationSeconds,
        input.expiresAt,
        now,
        now
      );
    return this.getOrderById(id)!;
  }

  getOrderById(id: string): OrderRecord | null {
    const row = this.db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapRow(row) : null;
  }

  listOrders(filter: ListOrdersFilter = {}): OrderRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filter.paymentStatus) {
      clauses.push("payment_status = ?");
      params.push(filter.paymentStatus);
    }
    if (filter.grantStatus) {
      clauses.push("grant_status = ?");
      params.push(filter.grantStatus);
    }
    if (filter.buyerFujiWallet) {
      clauses.push("buyer_fuji_wallet = ?");
      params.push(filter.buyerFujiWallet.toLowerCase());
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map(mapRow);
  }

  updateOrder(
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
  ): OrderRecord | null {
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
    const values: Array<string | number | null> = [];
    for (const [key, val] of Object.entries(patch)) {
      if (val === undefined) continue;
      const col = columnMap[key];
      if (!col) continue;
      sets.push(`${col} = ?`);
      values.push(val);
    }
    if (sets.length === 0) return this.getOrderById(id);

    sets.push("updated_at = ?");
    values.push(new Date().toISOString());
    values.push(id);

    this.db.prepare(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getOrderById(id);
  }
}

function mapRow(row: Record<string, unknown>): OrderRecord {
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
    expiresAt: String(row.expires_at),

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
    passGrantedAt: row.pass_granted_at ? String(row.pass_granted_at) : null,
    passExpiresAt: row.pass_expires_at ? String(row.pass_expires_at) : null,

    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
