import { SOURCE_CHAINS, type SourceChain } from "@grantis-stellar/sdk/escrow";
import { createPublicClient, createWalletClient, defineChain, http, keccak256, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export interface Call {
  to: Hex;
  data: Hex;
}

/** Sends transactions on other chains and pays the gas for them. */
export interface Carrier {
  address: string;
  /** Runs it without sending it. Throws if it would fail, and that costs nothing. */
  estimate(chain: SourceChain, call: Call): Promise<bigint>;
  /** Tells you the hash before anything is sent, so it's on record whatever happens next. */
  send(chain: SourceChain, call: Call, gas: bigint, beforeSending?: (txHash: Hex) => unknown): Promise<Hex>;
  /** What became of a transaction. "missing" means this chain has never heard of it. */
  check(chain: SourceChain, txHash: string): Promise<"landed" | "failed" | "pending" | "missing">;
  /** Chains where there's enough gas money for a few more. */
  covers(): Promise<SourceChain[]>;
}

const CHAINS = Object.keys(SOURCE_CHAINS) as SourceChain[];
const COVER_CHECK_MS = 60_000;
/** What one payment uses, rounded up. */
const PAYMENT_GAS = 400_000n;

export function createCarrier(key: string): Carrier {
  const account = privateKeyToAccount(key as Hex);
  const links = Object.fromEntries(
    CHAINS.map((name) => {
      const { chainId, rpcUrl } = SOURCE_CHAINS[name];
      const chain = defineChain({
        id: chainId,
        name,
        nativeCurrency: { name: "Gas", symbol: "GAS", decimals: 18 },
        rpcUrls: { default: { http: [rpcUrl] } },
      });
      return [
        name,
        {
          reader: createPublicClient({ chain, transport: http() }),
          wallet: createWalletClient({ account, chain, transport: http() }),
        },
      ];
    }),
  ) as unknown as Record<SourceChain, { reader: ReturnType<typeof createPublicClient>; wallet: ReturnType<typeof createWalletClient> }>;
  const turns = new Map<SourceChain, Promise<unknown>>();
  let covered: { at: number; chains: Promise<SourceChain[]> } | null = null;

  return {
    address: account.address,
    estimate: (chain, call) => links[chain].reader.estimateGas({ ...call, account }),

    send(name, call, gas, beforeSending) {
      // One at a time on each chain, because a wallet's transactions are numbered.
      const work = (turns.get(name) ?? Promise.resolve())
        .catch(() => {})
        .then(async () => {
          const { reader, wallet } = links[name];
          const request = await wallet.prepareTransactionRequest({
            ...call,
            account,
            chain: wallet.chain,
            gas: (gas * 13n) / 10n,
          });
          const raw = await account.signTransaction(request as Parameters<typeof account.signTransaction>[0]);
          const txHash = keccak256(raw);
          await beforeSending?.(txHash);
          await reader.sendRawTransaction({ serializedTransaction: raw });
          return txHash;
        });
      turns.set(name, work);
      return work;
    },

    async check(chain, txHash) {
      const { reader } = links[chain];
      const hash = txHash as Hex;
      const receipt = await reader.getTransactionReceipt({ hash }).catch(() => null);
      if (receipt) return receipt.status === "success" ? "landed" : "failed";
      return (await reader.getTransaction({ hash }).catch(() => null)) ? "pending" : "missing";
    },

    covers() {
      if (covered && Date.now() - covered.at < COVER_CHECK_MS) return covered.chains;
      const chains = Promise.all(
        CHAINS.map(async (name) => {
          try {
            const { reader } = links[name];
            const [money, price] = await Promise.all([reader.getBalance({ address: account.address }), reader.getGasPrice()]);
            return money > price * PAYMENT_GAS * 3n ? [name] : [];
          } catch {
            return [];
          }
        }),
      ).then((found) => found.flat());
      covered = { at: Date.now(), chains };
      return chains;
    },
  };
}
