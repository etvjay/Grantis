import { StrKey } from "@stellar/stellar-sdk";
import { encodeFunctionData, parseAbi } from "viem";
import { toHex, usdcUnits } from "./soroban.js";

/** Circle's CCTP V2 contracts share these addresses on every EVM testnet. */
export const CCTP_TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
export const CCTP_MESSAGE_TRANSMITTER = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";
export const STELLAR_DOMAIN = 27;
/** Circle's finality thresholds: soon after the payment, or once its chain can't undo it. */
const THRESHOLD = { fast: 1000, standard: 2000 } as const;
/** Most we let the fast lane cost, in parts per 10,000. It has been about 1 so far. */
const FAST_FEE_CAP = 5n;
const CIRCLE_API = "https://iris-api-sandbox.circle.com";

export type SourceChain = "avalanche-fuji" | "base-sepolia" | "ethereum-sepolia";
export type Hex = `0x${string}`;

export interface SourceChainInfo {
  key: SourceChain;
  name: string;
  chainId: number;
  /** Circle's number for this chain. */
  domain: number;
  usdc: Hex;
  /** What USDC calls itself here. Part of what a wallet signs. */
  usdcName: string;
  rpcUrl: string;
  explorer: string;
  /** How long Circle usually takes to attest a payment from here. */
  usualWait: { fast: string; standard: string };
}

export const SOURCE_CHAINS: Readonly<Record<SourceChain, SourceChainInfo>> = {
  "avalanche-fuji": {
    key: "avalanche-fuji",
    name: "Avalanche Fuji",
    chainId: 43113,
    domain: 1,
    usdc: "0x5425890298aed601595a70AB815c96711a31Bc65",
    usdcName: "USD Coin",
    rpcUrl: "https://api.avax-test.network/ext/bc/C/rpc",
    explorer: "https://testnet.snowtrace.io",
    usualWait: { fast: "a few seconds", standard: "a few seconds" },
  },
  "base-sepolia": {
    key: "base-sepolia",
    name: "Base Sepolia",
    chainId: 84532,
    domain: 6,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    usdcName: "USDC",
    rpcUrl: "https://sepolia.base.org",
    explorer: "https://sepolia.basescan.org",
    usualWait: { fast: "under a minute", standard: "about 25 minutes" },
  },
  "ethereum-sepolia": {
    key: "ethereum-sepolia",
    name: "Ethereum Sepolia",
    chainId: 11155111,
    domain: 0,
    usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    usdcName: "USDC",
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
    usualWait: { fast: "under a minute", standard: "about 25 minutes" },
  },
};

export function sourceChainByDomain(domain: number): SourceChainInfo | null {
  return Object.values(SOURCE_CHAINS).find((c) => c.domain === domain) ?? null;
}

/** An EVM transaction for any wallet to send. */
export interface EvmCall {
  chainId: number;
  to: Hex;
  data: Hex;
}

/** A transfer Circle is watching. Once `ready`, anyone can deliver it on the other side. */
export type CircleTransfer =
  | { state: "waiting" }
  | { state: "ready"; message: Hex; attestation: Hex };

export type RefundDelivery =
  | { state: "waiting" }
  /** Attested by Circle. Send `collect` from any wallet on the buyer's chain to finish. */
  | { state: "ready"; collect: EvmCall }
  | { state: "delivered" };

const ERC20 = parseAbi(["function approve(address spender, uint256 value) returns (bool)"]);
const MESSENGER = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);
const TRANSMITTER = parseAbi([
  "function receiveMessage(bytes message, bytes attestation) returns (bool)",
  "function usedNonces(bytes32 nonce) view returns (uint256)",
]);

/** An EVM address as the 32 bytes Circle and our contracts use. */
export function evmWord(address: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error(`"${address}" is not an EVM address.`);
  return address.slice(2).toLowerCase().padStart(64, "0");
}

/** What to send so that the full amount arrives, whichever lane it takes. In six decimals. */
export function burnAmounts(amount: string, speed: "fast" | "standard" = "fast") {
  const units = usdcUnits(amount);
  if (units <= 0n || units % 10n) throw new Error("USDC has six decimals on this chain.");
  const value = units / 10n;
  // Rounded up, so a small payment can still afford the fast lane.
  const fee = speed === "fast" ? (value * FAST_FEE_CAP + 9_999n) / 10_000n : 0n;
  return { value, fee, total: value + fee, finality: THRESHOLD[speed] };
}

/**
 * The two transactions that send USDC from another chain to one of our contracts on Stellar. The
 * contract is both the recipient and the only caller allowed to receive, and `hook` tells it what
 * the payment is for.
 */
export function buildBurn(input: {
  chain: SourceChain;
  /** What should arrive, in USDC. */
  amount: string;
  /**
   * `fast` (the default) takes seconds and adds a small Circle fee on top of the amount. What
   * Circle doesn't use arrives too. `standard` is free and can take 25 minutes.
   */
  speed?: "fast" | "standard";
  recipient: string;
  hook: Hex;
}): { total: bigint; approve: EvmCall; pay: EvmCall } {
  const { chain, amount, speed = "fast", recipient, hook } = input;
  const { chainId, usdc } = SOURCE_CHAINS[chain];
  const { fee, total, finality } = burnAmounts(amount, speed);
  const contract: Hex = `0x${toHex(StrKey.decodeContract(recipient))}`;
  return {
    total,
    approve: {
      chainId,
      to: usdc,
      data: encodeFunctionData({ abi: ERC20, args: [CCTP_TOKEN_MESSENGER, total] }),
    },
    pay: {
      chainId,
      to: CCTP_TOKEN_MESSENGER,
      data: encodeFunctionData({
        abi: MESSENGER,
        args: [total, STELLAR_DOMAIN, contract, usdc, contract, fee, finality, hook],
      }),
    },
  };
}

/** Circle gives each payment a number that's used once. Ours to find the order it became. */
export const messageNonce = (message: Hex): string => message.slice(2 + 24, 2 + 24 + 64);

/** What a Circle message will do when it's delivered. Nobody delivering it can change any of this. */
export function readBurn(message: Hex): { toDomain: number; recipient: Hex; units: bigint; sender: string } | null {
  const hex = message.slice(2);
  const part = (from: number, length: number) => hex.slice(2 * from, 2 * (from + length));
  // A 148-byte header, then the burn: version, token, recipient, amount, sender and fees.
  if (hex.length < 2 * (148 + 228)) return null;
  const recipient = part(148 + 36, 32);
  // An EVM address fills the last 20 of its 32 bytes.
  if (!recipient.startsWith("0".repeat(24))) return null;
  return {
    toDomain: parseInt(part(8, 4), 16),
    recipient: `0x${recipient.slice(24)}`,
    units: BigInt(`0x${part(148 + 68, 32)}`),
    sender: part(148 + 100, 32),
  };
}

/** Follows transfers between chains through Circle's public API. */
export function circleClient(options: { fetch?: typeof fetch; circleApiUrl?: string } = {}) {
  const request = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const api = options.circleApiUrl ?? CIRCLE_API;

  async function getTransfer(domain: number, txHash: string): Promise<CircleTransfer> {
    const response = await request(`${api}/v2/messages/${domain}?transactionHash=${txHash}`);
    // Circle answers 404 until it has seen the transaction.
    if (response.status === 404) return { state: "waiting" };
    if (!response.ok) throw new Error(`Circle's API answered with HTTP ${response.status}.`);
    const { messages } = (await response.json()) as {
      messages?: { status: string; message: Hex; attestation: Hex }[];
    };
    const found = messages?.[0];
    if (found?.status !== "complete") return { state: "waiting" };
    return { state: "ready", message: found.message, attestation: found.attestation };
  }

  async function getRefund(chain: SourceChain, refundTxHash: string): Promise<RefundDelivery> {
    const sent = await getTransfer(STELLAR_DOMAIN, refundTxHash);
    if (sent.state === "waiting") return sent;
    const { rpcUrl, chainId } = SOURCE_CHAINS[chain];
    const nonce: Hex = `0x${messageNonce(sent.message)}`;
    const response = await request(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [
          {
            to: CCTP_MESSAGE_TRANSMITTER,
            data: encodeFunctionData({ abi: TRANSMITTER, functionName: "usedNonces", args: [nonce] }),
          },
          "latest",
        ],
      }),
    });
    const { result } = (await response.json()) as { result?: Hex };
    if (!result) throw new Error(`Couldn't read ${SOURCE_CHAINS[chain].name}.`);
    if (BigInt(result) > 0n) return { state: "delivered" };
    return {
      state: "ready",
      collect: {
        chainId,
        to: CCTP_MESSAGE_TRANSMITTER,
        data: encodeFunctionData({
          abi: TRANSMITTER,
          functionName: "receiveMessage",
          args: [sent.message, sent.attestation],
        }),
      },
    };
  }

  return { getTransfer, getRefund };
}
