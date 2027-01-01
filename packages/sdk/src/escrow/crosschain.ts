import { StrKey } from "@stellar/stellar-sdk";
import { sha256 } from "viem";
import {
  SOURCE_CHAINS,
  buildBurn,
  circleClient,
  evmWord as word,
  sourceChainByDomain,
  type CircleTransfer,
  type EvmCall,
  type Hex,
  type RefundDelivery,
  type SourceChain,
  type SourceChainInfo,
} from "./circle.js";
import type { OrderStatus, OrderTransactions, Pass } from "./stellar.js";
import {
  SorobanContract,
  arg,
  assertOrderKey,
  randomKey,
  toHex,
  topic,
  type ContractErrors,
  type EscrowClientOptions,
} from "./soroban.js";

/** GrantisCrossChainEscrow on Stellar testnet. It has no admin and can't be changed. */
export const CROSS_CHAIN_ESCROW_CONTRACT_ID =
  "CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV";

export const CROSS_CHAIN_ESCROW_ERRORS: ContractErrors = {
  1: ["NotAPayment", "This isn't a USDC payment sent to the Grantis escrow."],
  2: ["NothingReceived", "Circle accepted the message, but no USDC arrived."],
  3: ["OrderNotFound", "No order has this key."],
  4: ["OrderClosed", "This order was already approved or refunded."],
  5: ["PastDeadline", "The studio ran out of time. This order can only be refunded now."],
  6: ["BeforeDeadline", "The studio still has time to answer, so this can't be refunded yet."],
};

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
  const circle = circleClient(options);
  const key = (orderKey: string) => arg.bytes(assertOrderKey(orderKey));

  return {
    contractId: contract.id,

    preparePayment({ chain, buyer, studio, amount, speed, salt = randomKey() }) {
      const orderKey = crossChainOrderKey(SOURCE_CHAINS[chain].domain, buyer, salt);
      return {
        orderKey,
        receiptId: `xesc_${orderKey}`,
        ...buildBurn({ chain, amount, speed, recipient: contract.id, hook: encodeEscrowRequest(studio, salt) }),
      };
    },

    getTransfer: (chain, payTxHash) => circle.getTransfer(SOURCE_CHAINS[chain].domain, payTxHash),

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

    getRefund: (chain, refundTxHash) => circle.getRefund(chain, refundTxHash),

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
