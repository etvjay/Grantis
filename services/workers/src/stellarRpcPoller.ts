import { Address, StrKey, scValToBigInt, xdr } from "@stellar/stellar-sdk";
import type { StellarForwardEvent } from "./stellarSettlement.js";

/**
 * Exact topic filter for CctpForwarder `mint_and_forward` event:
 * topics: ["mint_and_forward"]
 * data:   [forward_recipient: MuxedAddress, token: Address, amount: i128]
 */
export const MINT_AND_FORWARD_TOPIC_XDR = xdr.ScVal.scvSymbol("mint_and_forward").toXDR("base64");

export interface RawSorobanRpcEvent {
  type: string;
  ledger: number;
  ledgerClosedAt: string;
  contractId: string;
  id: string;
  pagingToken?: string;
  topic: string[];
  value: string;
  inSuccessfulContractCall?: boolean;
  txHash: string;
}

export interface GetEventsResult {
  events: StellarForwardEvent[];
  latestLedger: number;
  cursor: string | null;
}

function decodeScAddressToStrkey(val: xdr.ScVal): string {
  const scAddr = val.address();
  switch (scAddr.switch().name) {
    case "scAddressTypeMuxedAccount": {
      const m = scAddr.muxedAccount();
      const raw = Buffer.alloc(40);
      m.ed25519().copy(raw, 0);
      raw.writeBigUInt64BE(BigInt(m.id().toString()), 32);
      return StrKey.encodeMed25519PublicKey(raw);
    }
    case "scAddressTypeAccount":
    case "scAddressTypeContract":
      return Address.fromScAddress(scAddr).toString();
    default:
      throw new Error(`Unsupported ScAddress type: ${scAddr.switch().name}`);
  }
}

/**
 * Decodes a single raw Soroban RPC event emitted by Circle's `CctpForwarder`.
 * Returns null if the event is unsuccessful or does not match `mint_and_forward`.
 */
export function decodeCctpForwardEvent(
  raw: RawSorobanRpcEvent,
  networkPassphrase: string,
  eventIndex = 0
): StellarForwardEvent | null {
  if (raw.inSuccessfulContractCall === false) return null;
  if (raw.topic.length === 0 || raw.topic[0] !== MINT_AND_FORWARD_TOPIC_XDR) return null;

  const val = xdr.ScVal.fromXDR(raw.value, "base64");
  let forwardRecipientMuxed: string;
  let tokenContractId: string;
  let amountUnits: bigint;

  if (val.switch().name === "scvMap") {
    // Live circlefin/stellar-cctp CctpForwarder emits a map: { amount, forward_recipient, token }.
    const entries = val.map() ?? [];
    const byKey = new Map<string, xdr.ScVal>();
    for (const entry of entries) {
      byKey.set(entry.key().sym().toString(), entry.val());
    }
    const recipVal = byKey.get("forward_recipient");
    const tokenVal = byKey.get("token");
    const amountVal = byKey.get("amount");
    if (!recipVal || !tokenVal || !amountVal) {
      throw new Error("mint_and_forward map event missing required fields");
    }
    forwardRecipientMuxed = decodeScAddressToStrkey(recipVal);
    tokenContractId = decodeScAddressToStrkey(tokenVal);
    amountUnits = scValToBigInt(amountVal);
  } else {
    const tuple = val.vec();
    if (!tuple || tuple.length < 3) {
      throw new Error(`Unexpected mint_and_forward event payload length: ${tuple?.length ?? 0}`);
    }
    forwardRecipientMuxed = decodeScAddressToStrkey(tuple[0]);
    tokenContractId = decodeScAddressToStrkey(tuple[1]);
    amountUnits = scValToBigInt(tuple[2]);
  }

  return {
    networkPassphrase,
    txHashHex: raw.txHash,
    ledgerSequence: raw.ledger,
    ledgerClosedAt: raw.ledgerClosedAt,
    eventIndex,
    forwardRecipientMuxed,
    tokenContractId,
    amountUnits,
  };
}

/**
 * Fetches `getLatestLedger` from a Soroban RPC endpoint.
 */
export async function fetchStellarLatestLedger(params: {
  rpcUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<number> {
  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn(params.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger" }),
  });
  if (!res.ok) throw new Error(`Soroban RPC getLatestLedger HTTP ${res.status}`);
  const body = (await res.json()) as {
    result?: { sequence: number };
    error?: { message?: string };
  };
  if (body.error || typeof body.result?.sequence !== "number") {
    throw new Error(body.error?.message ?? "Invalid getLatestLedger response");
  }
  return body.result.sequence;
}

/**
 * Polls Soroban RPC `getEvents` for Circle `CctpForwarder.mint_and_forward` events.
 * Uses either `cursor` (preferred for continuous polling) or `startLedger`.
 */
export async function pollStellarForwardEvents(params: {
  rpcUrl: string;
  networkPassphrase: string;
  cctpForwarderContractId: string;
  startLedger?: number;
  cursor?: string;
  limit?: number;
  fetchImpl?: typeof fetch;
}): Promise<GetEventsResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  const requestParams: Record<string, unknown> = {
    filters: [
      {
        type: "contract",
        contractIds: [params.cctpForwarderContractId],
        topics: [[MINT_AND_FORWARD_TOPIC_XDR]],
      },
    ],
    pagination: {
      limit: params.limit ?? 50,
      ...(params.cursor ? { cursor: params.cursor } : {}),
    },
  };
  if (!params.cursor && params.startLedger !== undefined) {
    requestParams.startLedger = params.startLedger;
  }

  const res = await fetchFn(params.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getEvents",
      params: requestParams,
    }),
  });
  if (!res.ok) throw new Error(`Soroban RPC getEvents HTTP ${res.status}`);
  const body = (await res.json()) as {
    result?: { events?: RawSorobanRpcEvent[]; latestLedger?: number; cursor?: string };
    error?: { message?: string };
  };
  if (body.error) {
    throw new Error(body.error.message ?? "Soroban RPC getEvents error");
  }

  const rawEvents = body.result?.events ?? [];
  const events: StellarForwardEvent[] = [];
  for (let i = 0; i < rawEvents.length; i += 1) {
    const decoded = decodeCctpForwardEvent(rawEvents[i], params.networkPassphrase, i);
    if (decoded) events.push(decoded);
  }

  return {
    events,
    latestLedger: body.result?.latestLedger ?? 0,
    cursor: body.result?.cursor ?? params.cursor ?? null,
  };
}
