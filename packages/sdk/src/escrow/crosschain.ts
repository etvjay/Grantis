import { StrKey } from "@stellar/stellar-sdk";
import { encodeFunctionData, parseAbi, sha256 } from "viem";
import type { OrderStatus, OrderTransactions, Pass } from "./stellar.js";
import {
  SorobanContract,
  arg,
  assertOrderKey,
  randomKey,
  toHex,
  topic,
  usdcUnits,
  type ContractErrors,
  type EscrowClientOptions,
} from "./soroban.js";

/** GrantisCrossChainEscrow on Stellar testnet. It has no admin and can't be changed. */
export const CROSS_CHAIN_ESCROW_CONTRACT_ID =
  "CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV";

/** Circle's CCTP V2 contracts share these addresses on every EVM testnet. */
export const CCTP_TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
export const CCTP_MESSAGE_TRANSMITTER = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";
const STELLAR_DOMAIN = 27;
/** Circle's finality thresholds: soon after the payment, or once its chain can't undo it. */
const THRESHOLD = { fast: 1000, standard: 2000 } as const;
/** Most we let the fast lane cost, in parts per 10,000. It has been about 1 so far. */
const FAST_FEE_CAP = 5n;
const CIRCLE_API = "https://iris-api-sandbox.circle.com";

export const CROSS_CHAIN_ESCROW_ERRORS: ContractErrors = {
  1: ["NotAPayment", "This isn't a USDC payment sent to the Grantis escrow."],
  2: ["NothingReceived", "Circle accepted the message, but no USDC arrived."],
  3: ["OrderNotFound", "No order has this key."],
  4: ["OrderClosed", "This order was already approved or refunded."],
  5: ["PastDeadline", "The studio ran out of time. This order can only be refunded now."],
  6: ["BeforeDeadline", "The studio still has time to answer, so this can't be refunded yet."],
};

export type SourceChain = "avalanche-fuji" | "base-sepolia" | "ethereum-sepolia";
type Hex = `0x${string}`;

export interface SourceChainInfo {
  key: SourceChain;
  name: string;
  chainId: number;
  /** Circle's number for this chain. */
  domain: number;
  usdc: Hex;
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

export interface CrossChainOrder {
  orderKey: string;
  status: OrderStatus;
  /** Chain the money came from, and the only one a refund goes to. Null if we don't know it. */
  chain: SourceChainInfo | null;
  /** Wallet that paid. It holds the pass and receives any refund. */
  buyer: Hex;
  studio: string;
  /** Seven-decimal units: 10 USDC is 100000000n. */
  amount: bigint;
  openedAt: number;
  deadline: number;
  resolvedAt: number;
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

function word(address: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error(`"${address}" is not an EVM address.`);
  return address.slice(2).toLowerCase().padStart(64, "0");
}

/** What the contract reads: version, kind of studio address, the address itself, and a salt. */
export function encodeEscrowRequest(studio: string, salt: string): Hex {
  const account = StrKey.isValidEd25519PublicKey(studio);
  if (!account && !StrKey.isValidContract(studio)) {
    throw new Error(`"${studio}" is not a Stellar address. A studio starts with G or C.`);
  }
  const id = account ? StrKey.decodeEd25519PublicKey(studio) : StrKey.decodeContract(studio);
  return `0x01${account ? "00" : "01"}${toHex(id)}${assertOrderKey(salt)}`;
}

/** The key an order will have. Same sum as the contract's, so a receipt link can come first. */
export function crossChainOrderKey(domain: number, buyer: string, salt: string): string {
  return sha256(`0x${domain.toString(16).padStart(8, "0")}${word(buyer)}${assertOrderKey(salt)}`).slice(2);
}

export interface CrossChainEscrowClient {
  readonly contractId: string;
  /**
   * Build the two transactions a buyer signs on their own chain. Nothing is sent. Wait for
   * `approve` to confirm before sending `pay`, or the second one fails.
   */
  preparePayment(input: {
    chain: SourceChain;
    /** The wallet that will send both transactions. */
    buyer: string;
    studio: string;
    /** What the escrow should receive, in USDC, such as "10". */
    amount: string;
    /**
     * `fast` (the default) takes seconds and adds a small Circle fee on top of the amount. What
     * Circle doesn't use goes into the order. `standard` is free and can take 25 minutes.
     */
    speed?: "fast" | "standard";
    salt?: string;
  }): {
    orderKey: string;
    receiptId: string;
    /** Most that will leave the buyer's wallet, in six-decimal units. */
    total: bigint;
    approve: EvmCall;
    pay: EvmCall;
  };
  /** Has Circle attested this payment yet? Ask again every few seconds while it is `waiting`. */
  getTransfer(chain: SourceChain, payTxHash: string): Promise<CircleTransfer>;
  /** Bring an attested payment into escrow. Anyone can sign this. */
  open(transfer: { message: Hex; attestation: Hex }): Promise<{ orderKey: string; txHash: string }>;
  /** Pay the studio and start the buyer's pass, in one transaction. The signer is the studio. */
  approve(orderKey: string): Promise<{ txHash: string; expiresAt: number }>;
  /** Send the full amount back to the buyer's chain. The signer is the studio. */
  decline(orderKey: string): Promise<{ txHash: string }>;
  /** Send the money back after the deadline. Anyone can sign this. */
  refundExpired(orderKey: string): Promise<{ txHash: string }>;
  /** Follow a refund from its Stellar transaction to the buyer's wallet. */
  getRefund(chain: SourceChain, refundTxHash: string): Promise<RefundDelivery>;
  getOrder(orderKey: string): Promise<CrossChainOrder | null>;
  /** Is this wallet let in at this studio right now? Throws if the network can't be reached. */
  getPass(studio: string, buyer: string): Promise<Pass>;
  getTransactions(orderKey: string): Promise<OrderTransactions>;
  /** Keys of a studio's recent orders, newest first, about the last day. */
  listOrders(studio: string): Promise<string[]>;
  /** Keys of the orders this wallet recently paid for, at any studio, newest first. */
  listPurchases(buyer: string): Promise<string[]>;
}

/** Escrow for buyers who pay from Avalanche, Base or Ethereum. */
export function createCrossChainEscrowClient(
  options: EscrowClientOptions & { fetch?: typeof fetch; circleApiUrl?: string } = {},
): CrossChainEscrowClient {
  const contract = new SorobanContract(options, CROSS_CHAIN_ESCROW_CONTRACT_ID, CROSS_CHAIN_ESCROW_ERRORS);
  const request = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const circle = options.circleApiUrl ?? CIRCLE_API;
  const key = (orderKey: string) => arg.bytes(assertOrderKey(orderKey));

  async function transfer(domain: number, txHash: string): Promise<CircleTransfer> {
    const response = await request(`${circle}/v2/messages/${domain}?transactionHash=${txHash}`);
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

  return {
    contractId: contract.id,

    preparePayment({ chain, buyer, studio, amount, speed = "fast", salt = randomKey() }) {
      const { chainId, domain, usdc } = SOURCE_CHAINS[chain];
      const units = usdcUnits(amount);
      if (units <= 0n || units % 10n) throw new Error("USDC has six decimals on this chain.");
      const value = units / 10n;
      // Rounded up, so a small payment can still afford the fast lane.
      const fee = speed === "fast" ? (value * FAST_FEE_CAP + 9_999n) / 10_000n : 0n;
      const total = value + fee;
      const escrow: Hex = `0x${toHex(StrKey.decodeContract(contract.id))}`;
      const orderKey = crossChainOrderKey(domain, buyer, salt);
      return {
        orderKey,
        receiptId: `xesc_${orderKey}`,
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
            // The escrow is both the recipient and the only caller allowed to receive.
            args: [
              total,
              STELLAR_DOMAIN,
              escrow,
              usdc,
              escrow,
              fee,
              THRESHOLD[speed],
              encodeEscrowRequest(studio, salt),
            ],
          }),
        },
      };
    },

    getTransfer: (chain, payTxHash) => transfer(SOURCE_CHAINS[chain].domain, payTxHash),

    async open({ message, attestation }) {
      const { txHash, value } = await contract.write("open", [arg.bytes(message), arg.bytes(attestation)]);
      return { orderKey: toHex(value as Uint8Array), txHash };
    },

    async approve(orderKey) {
      const { txHash, value } = await contract.write("approve", [key(orderKey)]);
      return { txHash, expiresAt: Number(value) };
    },

    async decline(orderKey) {
      return { txHash: (await contract.write("decline", [key(orderKey)])).txHash };
    },

    async refundExpired(orderKey) {
      return { txHash: (await contract.write("refund_expired", [key(orderKey)])).txHash };
    },

    async getRefund(chain, refundTxHash) {
      const sent = await transfer(STELLAR_DOMAIN, refundTxHash);
      if (sent.state === "waiting") return sent;
      const { rpcUrl, chainId } = SOURCE_CHAINS[chain];
      const nonce: Hex = `0x${sent.message.slice(2 + 24, 2 + 24 + 64)}`;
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
    },

    async getOrder(orderKey) {
      const order = (await contract.read("get_order", key(orderKey))) as Record<string, unknown> | null;
      if (!order) return null;
      return {
        orderKey,
        status: (["held", "approved", "refunded"] as const)[Number(order.status)],
        chain: sourceChainByDomain(Number(order.source_domain)),
        buyer: `0x${toHex((order.buyer as Uint8Array).slice(12))}`,
        studio: String(order.studio),
        amount: BigInt(order.amount as bigint),
        openedAt: Number(order.opened_at),
        deadline: Number(order.approval_deadline),
        resolvedAt: Number(order.resolved_at),
      };
    },

    async getPass(studio, buyer) {
      const pass = (await contract.read("get_pass", arg.address(studio), arg.bytes(word(buyer)))) as {
        active: boolean;
        expires_at: bigint;
      };
      return { active: pass.active, expiresAt: Number(pass.expires_at) };
    },

    async getTransactions(orderKey) {
      const names = { payment_held: "pay", payment_approved: "approve", refund_sent: "refund" } as const;
      const found = await contract.events(Object.keys(names).map((n) => [topic(n), key(orderKey), "*"]));
      const out: OrderTransactions = {};
      for (const event of found) out[names[event.name as keyof typeof names]] ??= event.txHash;
      return out;
    },

    async listOrders(studio) {
      const found = await contract.events([[topic("payment_held"), "*", arg.address(studio)]]);
      return [...new Set(found.map((e) => toHex(e.topics[0] as Uint8Array)))].reverse();
    },

    async listPurchases(buyer) {
      const wanted = buyer.toLowerCase().replace(/^0x/, "").padStart(64, "0");
      const found = await contract.events([[topic("payment_held"), "*", "*"]]);
      const mine = found.filter((e) => toHex(e.data.buyer as Uint8Array) === wanted);
      return [...new Set(mine.map((e) => toHex(e.topics[0] as Uint8Array)))].reverse();
    },
  };
}
