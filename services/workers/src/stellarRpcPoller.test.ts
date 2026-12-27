import assert from "node:assert/strict";
import test from "node:test";
import { Address, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { deriveMuxedAddress } from "@grantis-stellar/protocol";
import {
  MINT_AND_FORWARD_TOPIC_XDR,
  decodeCctpForwardEvent,
  pollStellarForwardEvents,
  type RawSorobanRpcEvent,
} from "./stellarRpcPoller.js";

const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const PAYOUT_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const NETWORK = "Test SDF Network ; September 2015";

function buildMuxedScVal(muxedM: string): xdr.ScVal {
  const raw = StrKey.decodeMed25519PublicKey(muxedM);
  const ed25519 = raw.subarray(0, 32);
  const id = raw.readBigUInt64BE(32);
  return xdr.ScVal.scvAddress(
    xdr.ScAddress.scAddressTypeMuxedAccount(
      new xdr.MuxedEd25519Account({
        id: xdr.Uint64.fromString(id.toString()),
        ed25519: Buffer.from(ed25519),
      })
    )
  );
}

function buildMintAndForwardEvent(params: {
  muxedM: string;
  tokenC: string;
  amount: bigint;
  successful?: boolean;
}): RawSorobanRpcEvent {
  const value = xdr.ScVal.scvVec([
    buildMuxedScVal(params.muxedM),
    Address.fromString(params.tokenC).toScVal(),
    nativeToScVal(params.amount, { type: "i128" }),
  ]).toXDR("base64");

  return {
    type: "contract",
    ledger: 888_001,
    ledgerClosedAt: "2026-12-24T12:00:00Z",
    contractId: FORWARDER,
    id: "0001-0001",
    topic: [MINT_AND_FORWARD_TOPIC_XDR],
    value,
    inSuccessfulContractCall: params.successful ?? true,
    txHash: "ab".repeat(32),
  };
}

test("decodeCctpForwardEvent decodes real XDR MuxedAddress, token, and i128 amount", () => {
  const muxed = deriveMuxedAddress(PAYOUT_G, 42n);
  const raw = buildMintAndForwardEvent({ muxedM: muxed, tokenC: USDC_SAC, amount: 100_000_000n });
  const decoded = decodeCctpForwardEvent(raw, NETWORK, 2);
  assert.ok(decoded);
  assert.equal(decoded.forwardRecipientMuxed, muxed);
  assert.equal(decoded.tokenContractId, USDC_SAC);
  assert.equal(decoded.amountUnits, 100_000_000n);
  assert.equal(decoded.ledgerSequence, 888_001);
  assert.equal(decoded.eventIndex, 2);

  // Unsuccessful contract call must be ignored
  const failed = buildMintAndForwardEvent({
    muxedM: muxed,
    tokenC: USDC_SAC,
    amount: 100_000_000n,
    successful: false,
  });
  assert.equal(decodeCctpForwardEvent(failed, NETWORK), null);
});

test("pollStellarForwardEvents queries Soroban RPC getEvents with exact topic filter", async () => {
  const muxed = deriveMuxedAddress(PAYOUT_G, 99n);
  const raw = buildMintAndForwardEvent({ muxedM: muxed, tokenC: USDC_SAC, amount: 100_000_000n });

  let capturedBody: any = null;
  const result = await pollStellarForwardEvents({
    rpcUrl: "https://soroban-testnet.mock",
    networkPassphrase: NETWORK,
    cctpForwarderContractId: FORWARDER,
    startLedger: 888_000,
    fetchImpl: async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: { events: [raw], latestLedger: 888_010, cursor: "cur_1" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    },
  });

  assert.equal(capturedBody.method, "getEvents");
  assert.deepEqual(capturedBody.params.filters[0].contractIds, [FORWARDER]);
  assert.deepEqual(capturedBody.params.filters[0].topics, [[MINT_AND_FORWARD_TOPIC_XDR]]);
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].forwardRecipientMuxed, muxed);
  assert.equal(result.cursor, "cur_1");
  assert.equal(result.latestLedger, 888_010);
});
