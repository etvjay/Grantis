import { useEffect, useState } from "react";
import { ArrowRightIcon, WarningCircleIcon, WalletIcon } from "@phosphor-icons/react";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { Link } from "../routing/router";
import {
  clearPendingBurnTx,
  persistPendingBurnTx,
  sendCctpBurnWithHookTx,
  sendUsdcApproveTx,
  waitForEvmReceipt,
  EVM_TESTNET_CHAINS,
  type EvmChainKey,
} from "../wallets/evmWallet";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";

type CheckoutChainKey = "base-sepolia" | "avalanche-fuji" | "ethereum-sepolia" | "stellar-testnet";

interface CheckoutChainOption {
  key: CheckoutChainKey;
  label: string;
  gasAsset: string;
  isStellar: boolean;
}

const CHECKOUT_CHAINS: readonly CheckoutChainOption[] = [
  { key: "base-sepolia", label: "Base Sepolia (Chain ID 84532)", gasAsset: "test ETH", isStellar: false },
  { key: "avalanche-fuji", label: "Avalanche Fuji (Chain ID 43113)", gasAsset: "test AVAX", isStellar: false },
  { key: "ethereum-sepolia", label: "Ethereum Sepolia (Chain ID 11155111)", gasAsset: "test ETH", isStellar: false },
  { key: "stellar-testnet", label: "Stellar Testnet (native USDC)", gasAsset: "test XLM", isStellar: true },
];

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

interface CreateOrderResponse {
  order?: { id: string };
  receiptToken?: string;
  error?: string;
  depositForBurnWithHook?: {
    amount: string;
    destinationDomain: number;
    mintRecipient: `0x${string}`;
    burnToken: `0x${string}`;
    destinationCaller: `0x${string}`;
    maxFee: string;
    minFinalityThreshold: number;
    hookData: `0x${string}`;
  };
}

interface PublicCheckoutPageProps {
  handle: string;
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  freighterAddress: string | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

export function PublicCheckoutPage({
  handle,
  onNavigate,
  connectedWallet,
  freighterAddress,
  onConnectEvm,
  onConnectFreighter,
}: PublicCheckoutPageProps) {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const [chainKey, setChainKey] = useState<CheckoutChainKey>("base-sepolia");
  const [recipient, setRecipient] = useState(connectedWallet ?? "");
  const [stellarPayer, setStellarPayer] = useState(freighterAddress ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const privy = getPrivyOnboardingConfig();

  useEffect(() => {
    if (connectedWallet) setRecipient(connectedWallet);
  }, [connectedWallet]);

  useEffect(() => {
    if (freighterAddress) setStellarPayer(freighterAddress);
  }, [freighterAddress]);

  const chain = CHECKOUT_CHAINS.find((c) => c.key === chainKey) ?? CHECKOUT_CHAINS[0];
  const isKnownStudio = handle === "studio" || handle === "pilot";

  const trimmedRecipient = recipient.trim();
  const trimmedStellar = stellarPayer.trim();
  const isValidRecipient = EVM_ADDRESS_RE.test(trimmedRecipient);
  const isValidStellar = STELLAR_ADDRESS_RE.test(trimmedStellar);

  const canPay = chain.isStellar
    ? Boolean(freighterAddress && isValidStellar && isValidRecipient)
    : Boolean(connectedWallet && isValidRecipient && apiBase);

  const validationError = chain.isStellar
    ? trimmedStellar && !isValidStellar
      ? "Enter a valid Stellar G-account address (56 characters starting with G)."
      : trimmedRecipient && !isValidRecipient
        ? "Enter a valid EVM address (0x followed by 40 hex characters) for the pass recipient."
        : null
    : trimmedRecipient && !isValidRecipient
      ? "Enter a valid EVM address (0x followed by 40 hex characters)."
      : null;

  async function handleRealEvmPay() {
    setError(null);
    setStepMessage(null);

    if (!connectedWallet) {
      onConnectEvm();
      return;
    }
    if (!isValidRecipient) {
      setError("Enter a valid EVM address (0x followed by 40 hex characters) before paying.");
      return;
    }
    if (!apiBase) {
      setError("Live API endpoint is not configured in this build.");
      return;
    }

    const evmChainKey = chainKey as EvmChainKey;
    setSubmitting(true);
    try {
      setStepMessage("Creating order invoice on Grantis API…");
      const createRes = await fetch(`${apiBase}/v1/orders`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          buyerFujiWallet: trimmedRecipient,
          merchantHandle: `@${handle}`,
          sourceChain: evmChainKey,
        }),
      });
      const created = (await createRes.json().catch(() => ({}))) as CreateOrderResponse;
      if (!createRes.ok || !created.order?.id || !created.depositForBurnWithHook) {
        throw new Error(created.error || `Order creation failed (HTTP ${createRes.status}).`);
      }

      const burn = created.depositForBurnWithHook;
      setStepMessage(`Step 1 of 2: Approve 10 USDC on ${chain.label} in your wallet…`);
      const usdc = EVM_TESTNET_CHAINS[evmChainKey].usdcAddress;
      const approveHash = await sendUsdcApproveTx({
        from: connectedWallet as `0x${string}`,
        chainKey: evmChainKey,
        amount: BigInt(burn.amount),
        tokenAddress: usdc,
      });
      setStepMessage("Waiting for the approval to confirm…");
      await waitForEvmReceipt(approveHash);

      setStepMessage(`Step 2 of 2: Confirm the 10 USDC CCTP V2 transfer in your wallet…`);
      const txHash = await sendCctpBurnWithHookTx({
        from: connectedWallet as `0x${string}`,
        chainKey: evmChainKey,
        amount: BigInt(burn.amount),
        destinationDomain: burn.destinationDomain,
        mintRecipient: burn.mintRecipient,
        burnToken: usdc,
        destinationCaller: burn.destinationCaller,
        maxFee: BigInt(burn.maxFee),
        minFinalityThreshold: burn.minFinalityThreshold,
        hookData: burn.hookData,
      });

      persistPendingBurnTx({
        orderId: created.order.id,
        chainKey: evmChainKey,
        txHash,
        submittedAt: new Date().toISOString(),
      });

      setStepMessage("Recording payment transaction on Grantis API…");
      await fetch(`${apiBase}/v1/orders/${encodeURIComponent(created.order.id)}/payment-tx`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ txHash }),
      }).catch(() => undefined);

      clearPendingBurnTx();
      onNavigate(`/r/${created.order.id}`);
    } catch (e) {
      setStepMessage(null);
      setError(e instanceof Error ? e.message : "Payment failed or was rejected in your wallet.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleStellarPayNotice() {
    setError(null);
    if (!freighterAddress) {
      onConnectFreighter();
      return;
    }
    if (!isValidStellar) {
      setError("Connect a valid Stellar Testnet G-account wallet before continuing.");
      return;
    }
    if (!isValidRecipient) {
      setError("Enter a valid EVM address (0x…) to receive your pass after studio approval.");
      return;
    }
    setStepMessage(
      "Direct Stellar Testnet checkout creates a real Soroban escrow transfer. Use the live Stellar contract in Docs → Contracts or pay from Base Sepolia, Avalanche Fuji, or Ethereum Sepolia via CCTP V2 above.",
    );
  }

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Checkout">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <div style={{ justifySelf: "center" }}>
            <span className="gr-eyebrow">Public checkout · @{handle}</span>
          </div>
          <div className="gr-nav-actions">
            <Link to="/r" onNavigate={onNavigate} className="gr-btn-ghost">
              Find my receipt
            </Link>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 4,
          }}
        >
          <div style={{ flex: "1 1 auto" }}>
            <RouteBreadcrumbs
              items={[
                { label: "Grantis", to: "/" },
                { label: `@${handle}` },
              ]}
              backTo="/"
              backLabel="Back to Grantis"
              onNavigate={onNavigate}
            />
          </div>
          <div className="gr-demo-banner" style={{ marginBottom: 18 }}>
            Testnet only · real wallet transactions
          </div>
        </div>

        {!isKnownStudio ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              No active checkout for @{handle}.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
              This handle is not claimed in the preview registry. Try the studio checkout at{" "}
              <span className="gr-mono">/@studio</span>.
            </p>
            <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">
              Open /@studio
            </Link>
          </div>
        ) : (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 6,
              }}
            >
              <span className="gr-eyebrow">@{handle} · 30-day studio pass</span>
              <span className="gr-state" data-state="waiting">Approval required</span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 18 }}>
              10 USDC
            </h1>

            <div className="gr-field">
              <label htmlFor="gr-chain-select">Pay with</label>
              <select
                id="gr-chain-select"
                className="gr-select"
                value={chainKey}
                onChange={(e) => {
                  setChainKey(e.target.value as CheckoutChainKey);
                  setError(null);
                  setStepMessage(null);
                }}
              >
                {CHECKOUT_CHAINS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {chain.isStellar && (
              <div className="gr-field">
                <label htmlFor="gr-stellar-payer">Stellar Testnet wallet (G-account)</label>
                <input
                  id="gr-stellar-payer"
                  className="gr-input gr-mono"
                  value={stellarPayer}
                  onChange={(e) => setStellarPayer(e.target.value)}
                  placeholder="G..."
                  autoComplete="off"
                />
              </div>
            )}

            <div className="gr-field">
              <label htmlFor="gr-recipient">Pass recipient on Avalanche Fuji</label>
              <input
                id="gr-recipient"
                className="gr-input gr-mono"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x..."
                autoComplete="off"
              />
            </div>

            {validationError && (
              <p
                role="alert"
                style={{
                  margin: "8px 0 0",
                  fontSize: 12.5,
                  color: "#e8b4a0",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <WarningCircleIcon size={15} weight="regular" aria-hidden="true" />
                {validationError}
              </p>
            )}

            <dl className="gr-receipt-dl" style={{ marginTop: 16 }}>
              <div className="gr-receipt-dl-row">
                <dt>Studio pass</dt>
                <dd className="gr-mono gr-tabular">10 USDC</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Network fee</dt>
                <dd style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                  Separate estimate in {chain.gasAsset}
                </dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Merchant receives on</dt>
                <dd>Stellar Testnet (10 USDC)</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Pass delivered on</dt>
                <dd>Avalanche Fuji after approval</dd>
              </div>
            </dl>

            <div className="gr-transfer-notice">
              You pay now, and the studio approves before your pass starts. Refunds are not automatic yet.
            </div>

            {stepMessage && (
              <div
                role="status"
                style={{
                  marginBottom: 12,
                  padding: "10px 12px",
                  border: "1px solid #39362e",
                  background: "#151411",
                  color: "#e8d2ad",
                  fontSize: 13,
                }}
              >
                {stepMessage}
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  marginBottom: 12,
                  padding: "10px 12px",
                  border: "1px solid #8a4b3f",
                  background: "#1c1311",
                  color: "#f4cfc5",
                  fontSize: 13,
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {chain.isStellar ? (
                <>
                  <button
                    type="button"
                    className="gr-btn-copper gr-btn-copper-lg"
                    onClick={handleStellarPayNotice}
                    disabled={submitting || (Boolean(trimmedStellar) && !isValidStellar) || (Boolean(trimmedRecipient) && !isValidRecipient)}
                  >
                    {freighterAddress ? "Continue with Stellar Testnet" : "Connect Stellar wallet"}
                    <ArrowRightIcon size={16} weight="regular" aria-hidden="true" />
                  </button>
                  <button type="button" className="gr-btn-ghost" onClick={onConnectFreighter}>
                    <WalletIcon size={16} weight="regular" aria-hidden="true" />
                    {freighterAddress
                      ? `Stellar connected: ${freighterAddress.slice(0, 6)}…${freighterAddress.slice(-4)}`
                      : "Connect Stellar wallet"}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="gr-btn-copper gr-btn-copper-lg"
                    onClick={() => void handleRealEvmPay()}
                    disabled={
                      submitting ||
                      (Boolean(connectedWallet) && !canPay) ||
                      Boolean(validationError)
                    }
                  >
                    {submitting
                      ? "Waiting for wallet…"
                      : connectedWallet
                        ? `Pay 10 USDC on ${chain.label.split(" (")[0]}`
                        : "Connect EVM wallet to pay 10 USDC"}
                    <ArrowRightIcon size={16} weight="regular" aria-hidden="true" />
                  </button>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <button type="button" className="gr-btn-ghost" onClick={onConnectEvm}>
                      <WalletIcon size={16} weight="regular" aria-hidden="true" />
                      {connectedWallet
                        ? `EVM: ${connectedWallet.slice(0, 6)}…${connectedWallet.slice(-4)}`
                        : "Connect EVM wallet"}
                    </button>
                    <button type="button" className="gr-btn-ghost" onClick={onConnectFreighter}>
                      <WalletIcon size={16} weight="regular" aria-hidden="true" />
                      {freighterAddress
                        ? `Stellar: ${freighterAddress.slice(0, 5)}…${freighterAddress.slice(-4)}`
                        : "Connect Stellar wallet"}
                    </button>
                  </div>
                </>
              )}

              {!privy.configured && (
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-muted)", textAlign: "center" }}>
                  Email/Google sign-in requires <span className="gr-mono">VITE_PRIVY_APP_ID</span>. Use an EVM or Stellar browser wallet directly.
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
