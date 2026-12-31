import { useCallback, useEffect, useMemo, useState } from "react";
import {
  connectEvmWallet,
  findChainByChainId,
  getEthereumProvider,
} from "../wallets/evmWallet";
import {
  connectFreighterWallet,
  readCurrentFreighterSession,
  watchFreighterAccountChanges,
  type FreighterSession,
} from "../wallets/freighterWallet";

type EvmAddress = `0x${string}`;

/** Sign-in through Privy, on deployments that have it. */
export interface PrivyBridge {
  ready: boolean;
  authenticated: boolean;
  walletAddress: EvmAddress | null;
  chainIdHex: string | null;
  login: () => void;
  connectWallet: () => void;
  logout: () => void;
}

export interface Wallets {
  stellar: FreighterSession | null;
  evm: EvmAddress | null;
  evmChain: string | null;
  /** Looking for a wallet this browser used last time. */
  restoring: boolean;
  problem: string | null;
  clearProblem: () => void;
  connectStellar: () => Promise<boolean>;
  connectEvm: () => Promise<void>;
  /** Email or passkey. Missing where that isn't set up. */
  signIn?: () => void;
  forgetStellar: () => void;
  forgetEvm: () => void;
}

const STORAGE_KEY = "grantis:wallets";
type Kind = "stellar" | "evm";

/** Which kinds of wallet to look for on the next visit. Never an address. */
function remembered(): Kind[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((k): k is Kind => k === "stellar" || k === "evm") : [];
  } catch {
    return [];
  }
}

function remember(kind: Kind, on: boolean) {
  const rest = remembered().filter((k) => k !== kind);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(on ? [...rest, kind] : rest));
  } catch {
    // The visitor will just have to connect again next time.
  }
}

const within = <T,>(work: Promise<T | null>, ms: number) =>
  Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(done, ms, null))]);

export function useWallets(privy: PrivyBridge | null): Wallets {
  const [stellar, setStellar] = useState<FreighterSession | null>(null);
  const [injected, setInjected] = useState<{ address: EvmAddress; chainId: string } | null>(null);
  const [privyHidden, setPrivyHidden] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(() => remembered().length > 0);

  // Both wallets can say who is connected without asking the visitor again.
  useEffect(() => {
    const kinds = remembered();
    if (!kinds.length) return;
    let live = true;
    void Promise.all([
      kinds.includes("stellar") ? within(readCurrentFreighterSession(), 2_500) : null,
      kinds.includes("evm") && !privy ? within(readInjected(), 2_500) : null,
    ]).then(([session, account]) => {
      if (!live) return;
      if (session) setStellar((now) => now ?? session);
      if (account) setInjected((now) => now ?? account);
      setRestoring(false);
    });
    return () => {
      live = false;
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const watchStellar = Boolean(stellar);
  useEffect(() => {
    if (!watchStellar) return;
    return watchFreighterAccountChanges((next) => {
      if (!next) {
        setStellar(null);
        setProblem("Your Stellar wallet changed or locked. Connect it again.");
        return;
      }
      setStellar((now) =>
        now?.address === next.address && now.networkPassphrase === next.networkPassphrase ? now : next,
      );
    });
  }, [watchStellar]);

  const watchInjected = Boolean(injected);
  useEffect(() => {
    const eth = getEthereumProvider();
    if (!watchInjected || !eth?.on) return;
    const accounts = (list: unknown) => {
      const first: unknown = Array.isArray(list) ? list[0] : null;
      if (typeof first === "string" && first.startsWith("0x")) {
        setInjected((now) => now && { ...now, address: first as EvmAddress });
      } else {
        setInjected(null);
        setProblem("Your wallet changed or locked. Connect it again.");
      }
    };
    const chain = (id: unknown) => {
      if (typeof id === "string" && id) setInjected((now) => now && { ...now, chainId: id });
    };
    eth.on("accountsChanged", accounts);
    eth.on("chainChanged", chain);
    return () => {
      eth.removeListener?.("accountsChanged", accounts);
      eth.removeListener?.("chainChanged", chain);
    };
  }, [watchInjected]);

  const connectStellar = useCallback(async () => {
    setProblem(null);
    try {
      setStellar(await connectFreighterWallet());
      remember("stellar", true);
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The Stellar wallet didn’t connect.");
      return false;
    }
  }, []);

  const connectEvm = useCallback(async () => {
    setProblem(null);
    if (privy?.ready) {
      setPrivyHidden(false);
      privy.connectWallet();
      return;
    }
    try {
      const { address, chainIdHex } = await connectEvmWallet("base-sepolia");
      setInjected({ address, chainId: chainIdHex });
      remember("evm", true);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The wallet didn’t connect.");
    }
  }, [privy]);

  const clearProblem = useCallback(() => setProblem(null), []);
  const evm = injected?.address ?? (privyHidden ? null : (privy?.walletAddress ?? null));
  const chainId = injected?.chainId ?? privy?.chainIdHex ?? null;

  return useMemo(
    () => ({
      stellar,
      evm,
      evmChain: evm ? (findChainByChainId(chainId)?.label ?? null) : null,
      restoring,
      problem,
      clearProblem,
      connectStellar,
      connectEvm,
      signIn: privy?.ready
        ? () => {
            setPrivyHidden(false);
            privy.login();
          }
        : undefined,
      forgetStellar: () => {
        remember("stellar", false);
        setStellar(null);
      },
      forgetEvm: () => {
        remember("evm", false);
        setInjected(null);
        setPrivyHidden(true);
        if (privy?.authenticated) privy.logout();
      },
    }),
    [stellar, evm, chainId, restoring, problem, clearProblem, connectStellar, connectEvm, privy],
  );
}

async function readInjected() {
  const eth = getEthereumProvider();
  const accounts = (await eth?.request({ method: "eth_accounts" })) as string[] | undefined;
  const address = accounts?.[0];
  if (!eth || !address?.startsWith("0x")) return null;
  return { address: address as EvmAddress, chainId: String(await eth.request({ method: "eth_chainId" })) };
}
