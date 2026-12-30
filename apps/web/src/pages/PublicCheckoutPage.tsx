import { useEffect, useState } from "react";
import { ArrowRightIcon, WarningCircleIcon, WalletIcon } from "@phosphor-icons/react";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { Link } from "../routing/router";
import {
  clearPendingBurnTx,
  loadPendingBurnTx,
  persistPendingBurnTx,
  sendCctpBurnWithHookTx,
  sendUsdcApproveTx,
  waitForEvmReceipt,
  EVM_TESTNET_CHAINS,
  type EvmChainKey,
} from "../wallets/evmWallet";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import {
  newOrderKeyHex,
  openEscrowOrder,
  StellarTxConfirmationTimeoutError,
} from "../wallets/escrowClient";
import type { FreighterSession } from "../wallets/freighterWallet";
import {
  formatStellarEscrowError,
  getConfiguredStudioStellarAddress,
  removeLocalEscrowRecord,
  saveLocalEscrowRecord,
} from "../state/escrowStore";

type CheckoutChainKey = "stellar-testnet" | "base-sepolia" | "avalanche-fuji" | "ethereum-sepolia";

interface CheckoutChainOption {
  key: CheckoutChainKey;
  label: string;
  gasAsset: string;
  isStellar: boolean;
}

const CHECKOUT_CHAINS: readonly CheckoutChainOption[] = [
  { key: "stellar-testnet", label: "Stellar Testnet (native USDC)", gasAsset: "test XLM", isStellar: true },
  { key: "base-sepolia", label: "Base Sepolia (Chain ID 84532)", gasAsset: "test ETH", isStellar: false },
  { key: "avalanche-fuji", label: "Avalanche Fuji (Chain ID 43113)", gasAsset: "test AVAX", isStellar: false },
  { key: "ethereum-sepolia", label: "Ethereum Sepolia (Chain ID 11155111)", gasAsset: "test ETH", isStellar: false },
];

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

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
  freighterSession: FreighterSession | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

export function PublicCheckoutPage({
  handle,
  onNavigate,
  connectedWallet,
  freighterAddress,
  freighterSession,
  onConnectEvm,
  onConnectFreighter,
}: PublicCheckoutPageProps) {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const [chainKey, setChainKey] = useState<CheckoutChainKey>("stellar-testnet");
  const [recipient, setRecipient] = useState(connectedWallet ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const privy = getPrivyOnboardingConfig();
  const studioConfig = getConfiguredStudioStellarAddress();

  useEffect(() => {
    if (connectedWallet) setRecipient(connectedWallet);
  }, [connectedWallet]);

  useEffect(() => {
    if (!apiBase) return;
    const pending = loadPendingBurnTx();
    if (!pending) return;
    let cancelled = false;
    void fetch(`${apiBase}/v1/orders/${encodeURIComponent(pending.orderId)}/payment-tx`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ txHash: pending.txHash }),
    })
      .then((res) => {
        if (!cancelled && res.ok) clearPendingBurnTx();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  const chain = CHECKOUT_CHAINS.find((c) => c.key === chainKey) ?? CHECKOUT_CHAINS[0];
  const isKnownStudio = handle === "studio" || handle === "pilot";

  const trimmedRecipient = recipient.trim();
  const isValidRecipient = EVM_ADDRESS_RE.test(trimmedRecipient);
  const isSameAccountAsStudio = Boolean(
    chain.isStellar &&
      freighterAddress &&
      studioConfig.address &&
      freighterAddress === studioConfig.address,
  );
  const isWrongStellarNetwork = Boolean(
    chain.isStellar && freighterSession && !freighterSession.isTestnet,
  );

  const canPay = chain.isStellar
    ? Boolean(
        studioConfig.address &&
          freighterSession &&
          freighterAddress &&
          freighterSession.isTestnet &&
          !isSameAccountAsStudio,
      )
    : Boolean(connectedWallet && isValidRecipient && apiBase);

  const validationError = chain.isStellar
    ? !studioConfig.address
      ? studioConfig.reason
      : isWrongStellarNetwork
        ? "Switch your Stellar wallet to Testnet, then reconnect before paying."
        : isSameAccountAsStudio
          ? "Buyer and studio must be different Stellar accounts."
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
      const recRes = await fetch(
        `${apiBase}/v1/orders/${encodeURIComponent(created.order.id)}/payment-tx`,
        {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ txHash }),
        },
      ).catch(() => null);

      if (recRes && recRes.ok) {
        clearPendingBurnTx();
      }
      onNavigate(`/r/${created.order.id}`);
    } catch (e) {
      setStepMessage(null);
      setError(e instanceof Error ? e.message : "Payment failed or was rejected in your wallet.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStellarPay() {
    setError(null);
    setStepMessage(null);
    if (!studioConfig.address) {
      setError(studioConfig.reason);
      return;
    }
    if (!freighterSession || !freighterAddress) {
      onConnectFreighter();
      return;
    }
    if (!freighterSession.isTestnet) {
      setError("Switch your Stellar wallet to Testnet, then reconnect before paying.");
      return;
    }
    if (freighterSession.address === studioConfig.address) {
      setError("Buyer and studio must be different Stellar accounts.");
      return;
    }

    const studioAddress = studioConfig.address;
    setSubmitting(true);
    setStepMessage("Waiting for wallet…");
    const orderKeyHex = newOrderKeyHex();
    saveLocalEscrowRecord({
      orderKeyHex,
      buyer: freighterSession.address,
      studio: studioAddress,
      createdAt: new Date().toISOString(),
    });
    try {
      const { txHash } = await openEscrowOrder({
        buyer: freighterSession.address,
        studio: studioAddress,
        orderKeyHex,
        onSubmitted: (hash) => {
          setStepMessage("Payment sent, confirming on Stellar Testnet…");
          saveLocalEscrowRecord({
            orderKeyHex,
            buyer: freighterSession.address,
            studio: studioAddress,
            openTxHash: hash,
            pendingConfirmation: true,
          });
        },
      });
      saveLocalEscrowRecord({
        orderKeyHex,
        buyer: freighterSession.address,
        studio: studioAddress,
        openTxHash: txHash,
        pendingConfirmation: false,
      });
      onNavigate(`/r/esc_${orderKeyHex}`);
    } catch (e) {
      if (e instanceof StellarTxConfirmationTimeoutError) {
        saveLocalEscrowRecord({
          orderKeyHex,
          buyer: freighterSession.address,
          studio: studioAddress,
          openTxHash: e.txHash,
          pendingConfirmation: true,
        });
        onNavigate(`/r/esc_${orderKeyHex}`);
        return;
      }
      removeLocalEscrowRecord(orderKeyHex);
      setStepMessage(null);
      setError(formatStellarEscrowError(e, "payment"));
    } finally {
      setSubmitting(false);
    }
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
                <optgroup label="Stellar Testnet">
                  {CHECKOUT_CHAINS.filter((opt) => opt.isStellar).map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Other chains (beta)">
                  {CHECKOUT_CHAINS.filter((opt) => !opt.isStellar).map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {chain.isStellar ? (
              <div className="gr-field">
                <label htmlFor="gr-stellar-payer">Stellar Testnet wallet (G-account)</label>
                <input
                  id="gr-stellar-payer"
                  className="gr-input gr-mono"
                  value={freighterAddress ?? ""}
                  readOnly
                  placeholder="Connect your Stellar Testnet wallet below"
                  autoComplete="off"
                />
              </div>
            ) : (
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
            )}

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
                <dd>{chain.isStellar ? "Stellar Testnet after approval" : "Avalanche Fuji after approval"}</dd>
              </div>
            </dl>

            <div className="gr-transfer-notice">
              {chain.isStellar
                ? "Your 10 USDC is held in escrow. If the studio declines, you get it all back. If they don't answer within 24 hours, you can claim it back."
                : "Beta: payments from this chain are completed by hand and can take a while. Refunds are not automatic."}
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
                <button
                  type="button"
                  className="gr-btn-copper gr-btn-copper-lg"
                  onClick={() => void handleStellarPay()}
                  disabled={
                    submitting ||
                    !studioConfig.address ||
                    (Boolean(freighterAddress) && !canPay)
                  }
                >
                  {submitting
                    ? "Waiting for wallet…"
                    : freighterAddress
                      ? "Pay 10 USDC"
                      : "Connect Stellar wallet"}
                  <ArrowRightIcon size={16} weight="regular" aria-hidden="true" />
                </button>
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
