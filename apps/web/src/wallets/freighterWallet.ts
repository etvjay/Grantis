import {
  WatchWalletChanges,
  getAddress,
  getNetwork,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";

export const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const STELLAR_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";

export interface FreighterSession {
  address: string;
  network: string;
  networkPassphrase: string;
  isTestnet: boolean;
  /** Where it signs: a browser extension unless this says otherwise. */
  kind?: "test" | "email";
}

/** Wallets we hold or reach ourselves are always on testnet. */
export const testnetSession = (address: string, kind: "test" | "email"): FreighterSession => ({
  address,
  network: "TESTNET",
  networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  isTestnet: true,
  kind,
});

export async function connectFreighterWallet(): Promise<FreighterSession> {
  const conn = await isConnected();
  if (conn.error || !conn.isConnected) {
    throw new Error(
      "We couldn’t find a Stellar wallet in this browser. Varial, which used to be called Freighter, is a free one.",
    );
  }

  const access = await requestAccess();
  if (access.error || !access.address) {
    throw new Error(access.error?.message || "Varial (formerly Freighter) access was declined.");
  }

  const net = await getNetwork();
  if (net.error) {
    throw new Error(net.error.message || "Could not read Varial (formerly Freighter) network.");
  }

  const isTestnet = net.networkPassphrase === STELLAR_TESTNET_PASSPHRASE;
  return {
    address: access.address,
    network: net.network,
    networkPassphrase: net.networkPassphrase,
    isTestnet,
  };
}

export async function readCurrentFreighterSession(): Promise<FreighterSession | null> {
  try {
    const [addrRes, netRes] = await Promise.all([getAddress(), getNetwork()]);
    if (addrRes.error || !addrRes.address || netRes.error) return null;
    return {
      address: addrRes.address,
      network: netRes.network,
      networkPassphrase: netRes.networkPassphrase,
      isTestnet: netRes.networkPassphrase === STELLAR_TESTNET_PASSPHRASE,
    };
  } catch {
    return null;
  }
}

export function watchFreighterAccountChanges(
  onUpdate: (session: FreighterSession | null) => void,
  intervalMs = 2500,
): () => void {
  const watcher = new WatchWalletChanges(intervalMs);
  watcher.watch(({ address, network, networkPassphrase, error }) => {
    if (error || !address) {
      onUpdate(null);
      return;
    }
    onUpdate({
      address,
      network,
      networkPassphrase,
      isTestnet: networkPassphrase === STELLAR_TESTNET_PASSPHRASE,
    });
  });

  const handleFocus = () => {
    void readCurrentFreighterSession().then((session) => {
      onUpdate(session);
    });
  };
  if (typeof window !== "undefined") {
    window.addEventListener("focus", handleFocus);
  }

  return () => {
    watcher.stop();
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", handleFocus);
    }
  };
}

export async function signStellarTransactionXdr(
  transactionXdr: string,
  address: string
): Promise<{ signedTxXdr: string; signerAddress: string }> {
  const res = await signTransaction(transactionXdr, {
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    address,
  });
  if (res.error || !res.signedTxXdr) {
    throw new Error(res.error?.message || "Varial (formerly Freighter) declined to sign the transaction.");
  }
  return {
    signedTxXdr: res.signedTxXdr,
    signerAddress: res.signerAddress || address,
  };
}

export async function submitSignedStellarXdr(
  signedTxXdr: string,
  rpcUrl: string = STELLAR_TESTNET_RPC_URL
): Promise<{ txHash: string; status: string }> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "sendTransaction",
      params: { transaction: signedTxXdr },
    }),
  });
  if (!res.ok) {
    throw new Error(`Soroban RPC returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    result?: { hash?: string; status?: string; errorResultXdr?: string };
    error?: { message?: string };
  };
  if (data.error?.message) {
    throw new Error(data.error.message);
  }
  const hash = data.result?.hash;
  if (!hash) {
    throw new Error("Soroban RPC did not return a transaction hash.");
  }
  return {
    txHash: hash,
    status: data.result?.status ?? "PENDING",
  };
}
