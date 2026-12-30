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

const ERC20_APPROVE_ABI = parseAbi([
  "function approve(address spender, uint256 value) returns (bool)",
]);

const TOKEN_MESSENGER_V2_ABI = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

export function getEthereumProvider(): Eip1193Provider | undefined {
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
    throw new Error("No EVM browser wallet detected. You can still browse or paste an address.");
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

export async function connectEvmWallet(targetChainKey: EvmChainKey): Promise<{
  address: `0x${string}`;
  chainIdHex: string;
}> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error("No EVM browser wallet detected. Browse mode remains available without a wallet.");
  }
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts[0] as `0x${string}` | undefined;
  if (!address) {
    throw new Error("Wallet returned no account.");
  }
  const chain = await switchEvmChain(targetChainKey);
  const chainIdHex = (await eth.request({ method: "eth_chainId" })) as string;
  return { address, chainIdHex: chainIdHex || chain.chainIdHex };
}

export async function sendUsdcApproveTx(params: {
  from: `0x${string}`;
  chainKey: EvmChainKey;
  amount: bigint;
  spender?: `0x${string}`;
  tokenAddress?: `0x${string}`;
}): Promise<`0x${string}`> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("No EVM browser wallet detected.");
  await switchEvmChain(params.chainKey);
  const chain = EVM_TESTNET_CHAINS[params.chainKey];
  const data = encodeFunctionData({
    abi: ERC20_APPROVE_ABI,
    functionName: "approve",
    args: [params.spender ?? chain.tokenMessengerV2, params.amount],
  });
  return (await eth.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: params.from,
        to: params.tokenAddress ?? chain.usdcAddress,
        data,
      },
    ],
  })) as `0x${string}`;
}

export async function sendCctpBurnWithHookTx(params: {
  from: `0x${string}`;
  chainKey: EvmChainKey;
  amount: bigint;
  destinationDomain: number;
  mintRecipient: `0x${string}`;
  burnToken: `0x${string}`;
  destinationCaller: `0x${string}`;
  maxFee: bigint;
  minFinalityThreshold: number;
  hookData: `0x${string}`;
  tokenMessengerV2?: `0x${string}`;
}): Promise<`0x${string}`> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("No EVM browser wallet detected.");
  await switchEvmChain(params.chainKey);
  const chain = EVM_TESTNET_CHAINS[params.chainKey];
  const data = encodeFunctionData({
    abi: TOKEN_MESSENGER_V2_ABI,
    functionName: "depositForBurnWithHook",
    args: [
      params.amount,
      params.destinationDomain,
      params.mintRecipient,
      params.burnToken,
      params.destinationCaller,
      params.maxFee,
      params.minFinalityThreshold,
      params.hookData,
    ],
  });
  return (await eth.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: params.from,
        to: params.tokenMessengerV2 ?? chain.tokenMessengerV2,
        data,
      },
    ],
  })) as `0x${string}`;
}

/** Wait until a tx is mined. The CCTP burn reverts if the approve is not mined yet. */
export async function waitForEvmReceipt(txHash: `0x${string}`, timeoutMs = 180_000): Promise<void> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("No EVM browser wallet detected.");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const receipt = (await eth.request({
      method: "eth_getTransactionReceipt",
      params: [txHash],
    })) as { status?: string } | null;
    if (receipt) {
      if (receipt.status === "0x1") return;
      throw new Error("The transaction failed on-chain. Nothing was paid.");
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error("The approval is still confirming. Wait a minute, then try again.");
}

const PENDING_BURN_KEY = "grantis_pending_evm_burn_tx";

export interface PersistedBurnTx {
  orderId: string;
  chainKey: EvmChainKey;
  txHash: string;
  submittedAt: string;
}

export function persistPendingBurnTx(entry: PersistedBurnTx): void {
  try {
    localStorage.setItem(PENDING_BURN_KEY, JSON.stringify(entry));
  } catch {
    // ignore quota / SSR errors
  }
}

export function loadPendingBurnTx(): PersistedBurnTx | null {
  try {
    const raw = localStorage.getItem(PENDING_BURN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedBurnTx;
  } catch {
    return null;
  }
}

export function clearPendingBurnTx(): void {
  try {
    localStorage.removeItem(PENDING_BURN_KEY);
  } catch {
    // ignore
  }
}
