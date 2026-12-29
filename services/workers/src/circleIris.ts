import {
  CCTP_DOMAIN_AVALANCHE,
  CCTP_DOMAIN_STELLAR,
  contractStrkeyToBytes32,
  parseCctpForwarderHookData,
  parseRawCctpV2Message,
} from "@grantis-stellar/protocol";

/** Avalanche Fuji (1), Ethereum Sepolia (0), Base Sepolia (6). */
const EVM_SOURCE_DOMAINS: readonly number[] = [CCTP_DOMAIN_AVALANCHE, 0, 6];

export interface IrisMessageRecord {
  status: string;
  message?: `0x${string}`;
  attestation?: `0x${string}`;
}

export type IrisPollResult =
  | { state: "pending" }
  | {
      state: "complete";
      messageHex: `0x${string}`;
      attestationHex: `0x${string}`;
      nonce: `0x${string}`;
      amountEvmUnits: bigint;
      forwardRecipientMuxed: string;
    }
  | { state: "review"; reason: string };

/**
 * Fetches Circle Iris V2 attestation for an Avalanche Fuji burn tx (source domain 1).
 * Parses raw hex `message` bytes directly because Iris returns null decodedMessage
 * address fields on Stellar (domain 27) transfers.
 */
export async function pollIrisForFujiBurn(params: {
  irisHost: string;
  burnTxHash: string;
  expectedCctpForwarderC: string;
  expectedEvmAmountUnits: bigint;
  expectedInvoiceMuxedM: string;
  fetchImpl?: typeof fetch;
}): Promise<IrisPollResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  let msg: IrisMessageRecord | undefined;
  for (const domain of EVM_SOURCE_DOMAINS) {
    const url = `${params.irisHost.replace(/\/$/, "")}/v2/messages/${domain}?transactionHash=${encodeURIComponent(
      params.burnTxHash
    )}`;
    const res = await fetchFn(url);
    if (res.status === 404) continue;
    if (!res.ok) {
      throw new Error(`Circle Iris HTTP ${res.status}`);
    }
    const body = (await res.json()) as { messages?: IrisMessageRecord[] };
    msg = body.messages?.[0];
    if (msg) break;
  }
  if (!msg || msg.status !== "complete" || !msg.message || !msg.attestation) {
    return { state: "pending" };
  }

  const parsed = parseRawCctpV2Message(msg.message);
  if (!EVM_SOURCE_DOMAINS.includes(parsed.sourceDomain)) {
    return { state: "review", reason: `unexpected_source_domain:${parsed.sourceDomain}` };
  }
  if (parsed.destinationDomain !== CCTP_DOMAIN_STELLAR) {
    return { state: "review", reason: `unexpected_destination_domain:${parsed.destinationDomain}` };
  }

  const expectedForwarderB32 = contractStrkeyToBytes32(params.expectedCctpForwarderC).toLowerCase();
  if (parsed.destinationCaller.toLowerCase() !== expectedForwarderB32) {
    return { state: "review", reason: "destination_caller_mismatch" };
  }
  if (parsed.burnMessage.mintRecipient.toLowerCase() !== expectedForwarderB32) {
    return { state: "review", reason: "mint_recipient_mismatch" };
  }

  if (parsed.burnMessage.amount !== params.expectedEvmAmountUnits) {
    return {
      state: "review",
      reason: `amount_mismatch:expected_${params.expectedEvmAmountUnits}_got_${parsed.burnMessage.amount}`,
    };
  }

  let forwardRecipientMuxed: string;
  try {
    const hook = parseCctpForwarderHookData(parsed.burnMessage.hookData);
    forwardRecipientMuxed = hook.forwardRecipient;
  } catch (err) {
    return {
      state: "review",
      reason: `invalid_hook_data:${err instanceof Error ? err.message : "parse_failed"}`,
    };
  }

  if (forwardRecipientMuxed !== params.expectedInvoiceMuxedM) {
    return { state: "review", reason: "invoice_muxed_recipient_mismatch" };
  }

  return {
    state: "complete",
    messageHex: msg.message,
    attestationHex: msg.attestation,
    nonce: parsed.nonce,
    amountEvmUnits: parsed.burnMessage.amount,
    forwardRecipientMuxed,
  };
}
