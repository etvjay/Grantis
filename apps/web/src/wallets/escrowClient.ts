import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import {
  STELLAR_TESTNET_PASSPHRASE,
  STELLAR_TESTNET_RPC_URL,
  signStellarTransactionXdr,
} from "./freighterWallet";

import { STELLAR_USDC_SAC, TEN_USDC } from "../state/escrowRules";

export { STELLAR_USDC_SAC, TEN_USDC };

export const ESCROW_CONTRACT_ID = "CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6";
export const THIRTY_DAYS = 2_592_000n;

export type EscrowStatus = "escrowed" | "approved" | "refunded";

export interface EscrowOrderView {
  orderKeyHex: string;
  status: EscrowStatus;
  payer: string;
  beneficiary: string;
  studio: string;
  token: string;
  amountUnits: bigint;
  openedAt: number;
  approvalDeadline: number;
  resolvedAt: number;
}

const server = () => new rpc.Server(STELLAR_TESTNET_RPC_URL);
const addr = (a: string) => new Address(a).toScVal();
const u64 = (v: bigint) => nativeToScVal(v, { type: "u64" });
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}

const bytes32 = (hex: string) => {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("Invalid order key.");
  return nativeToScVal(hexToBytes(hex), { type: "bytes" });
};

export function newOrderKeyHex(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function openOrderArgs(p: {
  orderKeyHex: string;
  buyer: string;
  studio: string;
  deadlineUnix: bigint;
}): xdr.ScVal[] {
  return [
    bytes32(p.orderKeyHex), // order_key
    addr(STELLAR_USDC_SAC), // token
    addr(p.buyer), // payer
    addr(p.buyer), // refund_address
    addr(p.buyer), // beneficiary
    addr(p.studio), // studio
    addr(p.studio), // instructor
    i128(TEN_USDC), // amount
    i128(0n), // instructor_share
    u64(p.deadlineUnix), // approval_deadline
    bytes32(p.orderKeyHex), // settlement_ref
  ];
}

export class StellarTxConfirmationTimeoutError extends Error {
  readonly txHash: string;
  constructor(txHash: string) {
    super(`Transaction ${txHash} was sent and is still confirming.`);
    this.name = "StellarTxConfirmationTimeoutError";
    this.txHash = txHash;
  }
}

async function invoke(
  method: string,
  args: xdr.ScVal[],
  signer: string,
  onSubmitted?: (txHash: string) => void,
): Promise<string> {
  const s = server();
  const account = await s.getAccount(signer);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(ESCROW_CONTRACT_ID).call(method, ...args))
    .setTimeout(180)
    .build();
  // Simulates first, so contract errors show up before the wallet opens.
  const prepared = await s.prepareTransaction(tx);
  const { signedTxXdr } = await signStellarTransactionXdr(prepared.toXDR(), signer);
  const sent = await s.sendTransaction(
    TransactionBuilder.fromXDR(signedTxXdr, STELLAR_TESTNET_PASSPHRASE),
  );
  if (sent.status === "ERROR") throw new Error("Stellar rejected the transaction.");
  onSubmitted?.(sent.hash);
  let done: rpc.Api.GetTransactionResponse;
  try {
    done = await s.pollTransaction(sent.hash, { attempts: 30 });
  } catch {
    throw new StellarTxConfirmationTimeoutError(sent.hash);
  }
  if (done.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    throw new StellarTxConfirmationTimeoutError(sent.hash);
  }
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Transaction ${sent.hash} did not succeed (${done.status}).`);
  }
  return sent.hash;
}

export async function openEscrowOrder(p: {
  buyer: string;
  studio: string;
  orderKeyHex?: string;
  onSubmitted?: (txHash: string) => void;
}) {
  const orderKeyHex = p.orderKeyHex ?? newOrderKeyHex();
  const deadlineUnix = BigInt(Math.floor(Date.now() / 1000) + 24 * 60 * 60);
  const txHash = await invoke(
    "open_order",
    openOrderArgs({ orderKeyHex, buyer: p.buyer, studio: p.studio, deadlineUnix }),
    p.buyer,
    p.onSubmitted,
  );
  return { orderKeyHex, txHash };
}

export const approveEscrowOrder = (orderKeyHex: string, caller: string) =>
  invoke("approve_order", [bytes32(orderKeyHex), addr(caller), u64(THIRTY_DAYS)], caller);

export const declineEscrowOrder = (orderKeyHex: string, caller: string) =>
  invoke("decline_order", [bytes32(orderKeyHex), addr(caller)], caller);

export const refundExpiredEscrowOrder = (orderKeyHex: string, caller: string) =>
  invoke("refund_expired", [bytes32(orderKeyHex)], caller);

/** Read-only call: simulated, never signed, needs no wallet. */
async function read(method: string, args: xdr.ScVal[]): Promise<unknown> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(ESCROW_CONTRACT_ID).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server().simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return sim.result ? scValToNative(sim.result.retval) : null;
}

export async function getEscrowOrder(orderKeyHex: string): Promise<EscrowOrderView | null> {
  const o = (await read("get_order", [bytes32(orderKeyHex)])) as Record<string, unknown> | null;
  if (!o) return null;
  return {
    orderKeyHex,
    status: (["escrowed", "approved", "refunded"] as const)[Number(o.status)],
    payer: String(o.payer),
    beneficiary: String(o.beneficiary),
    studio: String(o.studio),
    token: String(o.token),
    amountUnits: BigInt(o.amount as bigint),
    openedAt: Number(o.opened_at),
    approvalDeadline: Number(o.approval_deadline),
    resolvedAt: Number(o.resolved_at),
  };
}

export async function getEscrowPass(wallet: string): Promise<{ active: boolean; expiresAt: number }> {
  const p = (await read("get_pass", [addr(wallet)])) as { active: boolean; expires_at: bigint };
  return { active: p.active, expiresAt: Number(p.expires_at) };
}

export interface EscrowOrderTxHashes {
  openTxHash?: string;
  approvalTxHash?: string;
  refundTxHash?: string;
}

/**
 * Orders stay open for 24 hours, so the event scan must reach back that far.
 * Stellar closes a ledger about every 5 seconds: 24h is 17,280 ledgers. The margin covers slow closes.
 */
const ORDER_LOOKBACK_LEDGERS = 18_000;

/** Look up tx hashes for one order from recent Soroban contract events. */
export async function getEscrowOrderTxHashes(orderKeyHex: string): Promise<EscrowOrderTxHashes> {
  if (!/^[0-9a-f]{64}$/.test(orderKeyHex)) return {};
  const s = server();
  const { sequence } = await s.getLatestLedger();
  const keyTopic = bytes32(orderKeyHex).toXDR("base64");
  const filters: rpc.Api.EventFilter[] = [
    {
      type: "contract",
      contractIds: [ESCROW_CONTRACT_ID],
      topics: [
        [xdr.ScVal.scvSymbol("order_escrowed").toXDR("base64"), keyTopic, "*"],
        [xdr.ScVal.scvSymbol("order_approved").toXDR("base64"), keyTopic, "*"],
        [xdr.ScVal.scvSymbol("order_refunded").toXDR("base64"), keyTopic, "*"],
      ],
    },
  ];
  const out: EscrowOrderTxHashes = {};
  let page = await s.getEvents({ startLedger: Math.max(1, sequence - ORDER_LOOKBACK_LEDGERS), filters, limit: 100 });
  for (;;) {
    for (const e of page.events) {
      if (!e.txHash || !e.topic[0]) continue;
      const name = String(scValToNative(e.topic[0]));
      if (name === "order_escrowed" && !out.openTxHash) out.openTxHash = e.txHash;
      if (name === "order_approved" && !out.approvalTxHash) out.approvalTxHash = e.txHash;
      if (name === "order_refunded" && !out.refundTxHash) out.refundTxHash = e.txHash;
    }
    if (!page.cursor || page.events.length < 100) break;
    page = await s.getEvents({ cursor: page.cursor, filters, limit: 100 });
  }
  return out;
}

/** Recent orders for one studio, newest first. RPC keeps only recent events, so also cache keys locally. */
export async function listRecentEscrowOrderKeys(studio: string): Promise<string[]> {
  const s = server();
  const { sequence } = await s.getLatestLedger();
  const filters: rpc.Api.EventFilter[] = [
    {
      type: "contract",
      contractIds: [ESCROW_CONTRACT_ID],
      topics: [[xdr.ScVal.scvSymbol("order_escrowed").toXDR("base64"), "*", addr(studio).toXDR("base64")]],
    },
  ];
  const keys: string[] = [];
  let page = await s.getEvents({ startLedger: Math.max(1, sequence - ORDER_LOOKBACK_LEDGERS), filters, limit: 100 });
  for (;;) {
    for (const e of page.events) {
      const rawTopic = scValToNative(e.topic[1]);
      if (rawTopic instanceof Uint8Array) keys.push(bytesToHex(rawTopic));
    }
    if (!page.cursor || page.events.length < 100) break;
    page = await s.getEvents({ cursor: page.cursor, filters, limit: 100 });
  }
  return [...new Set(keys)].reverse();
}
