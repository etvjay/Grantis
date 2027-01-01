import { encodeFunctionData, parseAbi } from "viem";

export type EvmChainKey = "avalanche-fuji" | "ethereum-sepolia" | "base-sepolia";

export interface EvmChainConfig {
  key: EvmChainKey;
  label: string;
  chainId: number;
  chainIdHex: `0x${string}`;
  cctpDomain: number;
  rpcUrl: string;
  explorerTxUrl: (hash: string) => string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  usdcAddress: `0x${string}`;
  tokenMessengerV2: `0x${string}`;
}

/**
 * Circle CCTP V2 TokenMessengerV2 testnet address (verified against Circle docs).
 * Shared across Ethereum Sepolia (d0), Avalanche Fuji (d1), and Base Sepolia (d6).
 */
export const CCTP_TESTNET_TOKEN_MESSENGER_V2 =
  "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA" as const;

export const EVM_TESTNET_CHAINS: Record<EvmChainKey, EvmChainConfig> = {
  "avalanche-fuji": {
    key: "avalanche-fuji",
    label: "Avalanche Fuji",
    chainId: 43113,
    chainIdHex: "0xa869",
    cctpDomain: 1,
    rpcUrl: "https://api.avax-test.network/ext/bc/C/rpc",
    explorerTxUrl: (h) => `https://testnet.snowtrace.io/tx/${h}`,
    nativeCurrency: { name: "AVAX", symbol: "AVAX", decimals: 18 },
    usdcAddress: "0x5425890298aed601595a70AB815c96711a31Bc65",
    tokenMessengerV2: CCTP_TESTNET_TOKEN_MESSENGER_V2,
  },
  "ethereum-sepolia": {
    key: "ethereum-sepolia",
    label: "Ethereum Sepolia",
    chainId: 11155111,
    chainIdHex: "0xaa36a7",
    cctpDomain: 0,
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorerTxUrl: (h) => `https://sepolia.etherscan.io/tx/${h}`,
    nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    usdcAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    tokenMessengerV2: CCTP_TESTNET_TOKEN_MESSENGER_V2,
  },
  "base-sepolia": {
    key: "base-sepolia",
    label: "Base Sepolia",
    chainId: 84532,
    chainIdHex: "0x14a34",
    cctpDomain: 6,
    rpcUrl: "https://sepolia.base.org",
    explorerTxUrl: (h) => `https://sepolia.basescan.org/tx/${h}`,
    nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    usdcAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    tokenMessengerV2: CCTP_TESTNET_TOKEN_MESSENGER_V2,
  },
};

export const EVM_CHAIN_LIST: readonly EvmChainConfig[] = [
  EVM_TESTNET_CHAINS["avalanche-fuji"],
  EVM_TESTNET_CHAINS["ethereum-sepolia"],
  EVM_TESTNET_CHAINS["base-sepolia"],
];

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

const NO_WALLET = "We couldn’t find a wallet for Base, Avalanche or Ethereum in this browser.";
const ERC20_BALANCE_ABI = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);

let embedded: Eip1193Provider | null = null;

/** A wallet made by signing in with email isn't a browser extension, so it has to be handed over. */
export function setEmbeddedProvider(provider: Eip1193Provider | null) {
  embedded = provider;
}

export function getEthereumProvider(): Eip1193Provider | undefined {
  if (embedded) return embedded;
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
}

export function findChainByChainId(chainIdHex: string | null): EvmChainConfig | null {
  if (!chainIdHex) return null;
  const normalized = chainIdHex.toLowerCase();
  return EVM_CHAIN_LIST.find((c) => c.chainIdHex.toLowerCase() === normalized) ?? null;
}

export async function switchEvmChain(chainKey: EvmChainKey): Promise<EvmChainConfig> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error(NO_WALLET);
  }
  const chain = EVM_TESTNET_CHAINS[chainKey];
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chain.chainIdHex }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: chain.chainIdHex,
            chainName: chain.label,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [chain.rpcUrl],
          },
        ],
      });
    } else {
      throw err;
    }
  }
  return chain;
}

/** Connecting doesn't change the wallet's network. Each payment switches to the one it needs. */
export async function connectEvmWallet(): Promise<{
  address: `0x${string}`;
  chainIdHex: string;
}> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error(NO_WALLET);
  }
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts[0] as `0x${string}` | undefined;
  if (!address) {
    throw new Error("Wallet returned no account.");
  }
  return { address, chainIdHex: (await eth.request({ method: "eth_chainId" })) as string };
}

/** Ask the wallet to send a transaction the SDK prepared. */
export async function sendEvmCall(
  from: `0x${string}`,
  chainKey: EvmChainKey,
  call: { to: `0x${string}`; data: `0x${string}` },
): Promise<`0x${string}`> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error(NO_WALLET);
  await switchEvmChain(chainKey);
  return (await eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: call.to, data: call.data }],
  })) as `0x${string}`;
}

/** A wallet's USDC on the chain it is connected to, in six-decimal units. */
export async function readUsdcBalance(owner: `0x${string}`, chainKey: EvmChainKey): Promise<bigint> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error(NO_WALLET);
  await switchEvmChain(chainKey);
  const data = encodeFunctionData({ abi: ERC20_BALANCE_ABI, args: [owner] });
  const result = (await eth.request({
    method: "eth_call",
    params: [{ to: EVM_TESTNET_CHAINS[chainKey].usdcAddress, data }, "latest"],
  })) as `0x${string}`;
  return BigInt(result);
}

/** Wait until a transaction is mined. Paying fails if the approval before it is not. */
export async function waitForEvmReceipt(txHash: `0x${string}`, timeoutMs = 180_000): Promise<void> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error(NO_WALLET);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const receipt = (await eth.request({
      method: "eth_getTransactionReceipt",
      params: [txHash],
    })) as { status?: string } | null;
    if (receipt) {
      if (receipt.status === "0x1") return;
      throw new Error("The transaction failed on-chain, so nothing moved.");
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error("It’s still confirming. Wait a minute, then try again.");
}

/** Asks a wallet to sign a payment for someone else to send. Costs nothing and moves nothing yet. */
export async function signEvmPayment(address: string, chainKey: EvmChainKey, toSign: object): Promise<`0x${string}`> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("Connect that wallet first.");
  // Wallets only sign for the network they're on.
  await switchEvmChain(chainKey);
  return (await eth.request({ method: "eth_signTypedData_v4", params: [address, JSON.stringify(toSign)] })) as `0x${string}`;
}

/** Asks a wallet to sign some words. Moves no money and costs nothing. */
export async function signEvmMessage(address: string, message: string): Promise<string> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("Connect that wallet first.");
  const hex = `0x${Array.from(new TextEncoder().encode(message), (b) => b.toString(16).padStart(2, "0")).join("")}`;
  return String(await eth.request({ method: "personal_sign", params: [hex, address] }));
}
