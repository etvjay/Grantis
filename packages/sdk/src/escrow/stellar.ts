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

/** GrantisEscrowRouter on Stellar testnet. */
export const ESCROW_CONTRACT_ID = "CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6";
export const TESTNET_USDC_CONTRACT_ID = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const DAY = 86_400;
export const PASS_SECONDS = 30 * DAY;

export const ESCROW_ERRORS: ContractErrors = {
  1: ["AlreadyInitialized", "This contract has already been set up."],
  2: ["NotInitialized", "This contract hasn't been set up yet."],
  3: ["OrderNotFound", "No order has this key."],
  4: ["OrderAlreadyExists", "An order with this key already exists. Use a new key."],
  5: ["InvalidAmount", "The amount must be more than zero."],
  6: ["InvalidSplit", "The instructor's share can't be more than the amount."],
  7: ["OrderNotEscrowed", "This order was already approved or refunded."],
  8: ["BeforeDeadline", "The studio still has time to answer, so this can't be refunded yet."],
  9: ["PastDeadline", "The studio ran out of time. This order can only be refunded now."],
  10: ["InvalidDeadline", "The deadline must be in the future."],
  11: ["InvalidDuration", "A pass lasts between one second and 30 days."],
  12: ["ArithmeticOverflow", "The numbers are too large."],
  13: ["Unauthorized", "Only this order's studio or the Grantis operator can do that."],
};

export type OrderStatus = "held" | "approved" | "refunded";

export interface EscrowOrder {
  orderKey: string;
  status: OrderStatus;
  payer: string;
  /** Wallet that gets the pass. */
  beneficiary: string;
  refundTo: string;
  studio: string;
  token: string;
  /** Seven-decimal units: 10 USDC is 100000000n. */
  amount: bigint;
  /** Unix seconds. */
  openedAt: number;
  deadline: number;
  /** 0 until the order is approved or refunded. */
  resolvedAt: number;
}

export interface Pass {
  active: boolean;
  /** Unix seconds, or 0 if this wallet never had one. */
  expiresAt: number;
}

export interface OrderTransactions {
  pay?: string;
  approve?: string;
  refund?: string;
}

export interface EscrowClient {
  readonly contractId: string;
  /** Lock a payment. The signer pays, gets any refund, and gets the pass unless `passFor` says who does. */
  pay(input: {
    studio: string;
    /** In USDC, such as "10". */
    amount: string;
    /** Pay for someone else: this wallet gets the pass. Any refund still comes back to the signer. */
    passFor?: string;
    /** Choose the key yourself to know the receipt link before paying. */
    orderKey?: string;
    /** How long the studio has to answer. 24 hours unless you say otherwise. */
    deadlineSeconds?: number;
    onSubmitted?: (txHash: string) => void;
  }): Promise<{ orderKey: string; receiptId: string; txHash: string }>;
  /** Pay the studio and start the buyer's pass, in one transaction. The signer is the studio. */
  approve(orderKey: string, passSeconds?: number): Promise<{ txHash: string; expiresAt: number }>;
  /** Send the full amount back now. The signer is the studio. */
  decline(orderKey: string): Promise<{ txHash: string }>;
  /** Send the money back after the deadline. Anyone can sign this. */
  refundExpired(orderKey: string): Promise<{ txHash: string }>;
  getOrder(orderKey: string): Promise<EscrowOrder | null>;
  /** Is this wallet let in right now? Throws if the network can't be reached; never guesses. */
  getPass(wallet: string): Promise<Pass>;
  /** Transaction hashes for a recent order, about the last day. */
  getTransactions(orderKey: string): Promise<OrderTransactions>;
  /** Keys of a studio's recent orders, newest first, about the last day. */
  listOrders(studio: string): Promise<string[]>;
  /** Keys of recent orders this wallet paid for, or gets the pass from, at any studio. Newest first. */
  listPurchases(buyer: string): Promise<string[]>;
}

/** Escrow for buyers who pay from a Stellar wallet. */
export function createEscrowClient(options: EscrowClientOptions = {}): EscrowClient {
  const contract = new SorobanContract(options, ESCROW_CONTRACT_ID, ESCROW_ERRORS);
  const key = (orderKey: string) => arg.bytes(assertOrderKey(orderKey));
  const caller = () => {
    if (!options.signer) throw new Error("Pass a signer to the client to send transactions.");
    return arg.address(options.signer.address);
  };

  return {
    contractId: contract.id,

    async pay({ studio, amount, passFor, orderKey = randomKey(), deadlineSeconds = DAY, onSubmitted }) {
      const buyer = caller();
      const deadline = BigInt(Math.floor(Date.now() / 1000) + deadlineSeconds);
      const { txHash } = await contract.write(
        "open_order",
        [
          key(orderKey),
          arg.address(TESTNET_USDC_CONTRACT_ID),
          buyer, // payer
          buyer, // refund address
          passFor ? arg.address(passFor) : buyer, // who gets the pass
          arg.address(studio),
          arg.address(studio), // instructor: no split
          arg.i128(usdcUnits(amount)),
          arg.i128(0n),
          arg.u64(deadline),
          key(orderKey), // settlement reference
        ],
        onSubmitted,
      );
      return { orderKey, receiptId: `esc_${orderKey}`, txHash };
    },

    async approve(orderKey, passSeconds = PASS_SECONDS) {
      const { txHash, value } = await contract.write("approve_order", [
        key(orderKey),
        caller(),
        arg.u64(BigInt(passSeconds)),
      ]);
      return { txHash, expiresAt: Number(value) };
    },

    async decline(orderKey) {
      const { txHash } = await contract.write("decline_order", [key(orderKey), caller()]);
      return { txHash };
    },

    async refundExpired(orderKey) {
      const { txHash } = await contract.write("refund_expired", [key(orderKey)]);
      return { txHash };
    },

    async getOrder(orderKey) {
      const order = (await contract.read("get_order", key(orderKey))) as Record<string, unknown> | null;
      if (!order) return null;
      return {
        orderKey,
        status: (["held", "approved", "refunded"] as const)[Number(order.status)],
        payer: String(order.payer),
        beneficiary: String(order.beneficiary),
        refundTo: String(order.refund_address),
        studio: String(order.studio),
        token: String(order.token),
        amount: BigInt(order.amount as bigint),
        openedAt: Number(order.opened_at),
        deadline: Number(order.approval_deadline),
        resolvedAt: Number(order.resolved_at),
      };
    },

    async getPass(wallet) {
      const pass = (await contract.read("get_pass", arg.address(wallet))) as {
        active: boolean;
        expires_at: bigint;
      };
      return { active: pass.active, expiresAt: Number(pass.expires_at) };
    },

    async getTransactions(orderKey) {
      const names = { order_escrowed: "pay", order_approved: "approve", order_refunded: "refund" } as const;
      const found = await contract.events(Object.keys(names).map((n) => [topic(n), key(orderKey), "*"]));
      const out: OrderTransactions = {};
      for (const event of found) out[names[event.name as keyof typeof names]] ??= event.txHash;
      return out;
    },

    async listOrders(studio) {
      const found = await contract.events([[topic("order_escrowed"), "*", arg.address(studio)]]);
      return [...new Set(found.map((e) => toHex(e.topics[0] as Uint8Array)))].reverse();
    },

    async listPurchases(buyer) {
      const found = await contract.events([[topic("order_escrowed"), "*", "*"]]);
      const mine = found.filter((e) => e.data.beneficiary === buyer || e.data.refund_address === buyer);
      return [...new Set(mine.map((e) => toHex(e.topics[0] as Uint8Array)))].reverse();
    },
  };
}
