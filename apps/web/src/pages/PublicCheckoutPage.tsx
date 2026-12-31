import { useState } from "react";
import { ArrowRightIcon, WarningCircleIcon, WalletIcon } from "@phosphor-icons/react";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { TestMoney } from "../components/TestMoney";
import { Link } from "../routing/router";
import { SOURCE_CHAINS } from "@grantis-stellar/sdk/escrow";
import {
  readUsdcBalance,
  sendEvmCall,
  waitForEvmReceipt,
  type EvmChainKey,
} from "../wallets/evmWallet";
import {
  crossChainEscrow,
  newOrderKeyHex,
  openEscrowOrder,
  StellarTxConfirmationTimeoutError,
} from "../wallets/escrowClient";
import type { FreighterSession } from "../wallets/freighterWallet";
import { crossChainReceiptPath, saveCrossChainRecord } from "../state/crossChainStore";
import {
  STELLAR_ADDRESS_RE,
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

/**
 * `/@studio?studio=G…` pays any Stellar wallet instead of the official studio, so one person with
 * two wallets can try both sides of an order.
 */
function readTestStudio(): string | null {
  const raw = new URLSearchParams(window.location.search).get("studio")?.trim() ?? "";
  return STELLAR_ADDRESS_RE.test(raw) ? raw : null;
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
  const [chainKey, setChainKey] = useState<CheckoutChainKey>("stellar-testnet");
  const [submitting, setSubmitting] = useState(false);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const official = getConfiguredStudioStellarAddress();
  const testStudio = readTestStudio();
  const studioConfig = testStudio ? { address: testStudio, reason: null } : official;

  const chain = CHECKOUT_CHAINS.find((c) => c.key === chainKey) ?? CHECKOUT_CHAINS[0];
  const isKnownStudio = handle === "studio" || handle === "pilot";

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
    : Boolean(connectedWallet && studioConfig.address);

  const validationError = !studioConfig.address
    ? studioConfig.reason
    : !chain.isStellar
      ? null
      : isWrongStellarNetwork
        ? "Switch your Stellar wallet to Testnet, then reconnect before paying."
        : isSameAccountAsStudio
          ? "Buyer and studio must be different Stellar accounts."
          : null;

  /** Pay from another chain. The money goes to the escrow on Stellar, not to the studio. */
  async function handleCrossChainPay() {
    setError(null);
    setStepMessage(null);
    if (!connectedWallet) return onConnectEvm();
    const chainKey_ = chainKey as EvmChainKey;
    const { name } = SOURCE_CHAINS[chainKey_];
    const buyer = connectedWallet as `0x${string}`;
    const studio = studioConfig.address;
    if (!studio) return;

    setSubmitting(true);
    try {
      const payment = crossChainEscrow.preparePayment({ chain: chainKey_, buyer, studio, amount: "10" });
      setStepMessage(`Checking your USDC on ${name}…`);
      const balance = await readUsdcBalance(buyer, chainKey_);
      if (balance < payment.total) {
        throw new Error(
          `This wallet has ${Number(balance) / 1e6} test USDC on ${name}, and this needs ${Number(payment.total) / 1e6}. You can get some free at faucet.circle.com.`,
        );
      }

      setStepMessage("Step 1 of 2: allow 10 USDC in your wallet…");
      const allowed = await sendEvmCall(buyer, chainKey_, payment.approve);
      setStepMessage("Waiting for that to confirm…");
      await waitForEvmReceipt(allowed);

      setStepMessage("Step 2 of 2: confirm the payment in your wallet…");
      const payTx = await sendEvmCall(buyer, chainKey_, payment.pay);
      saveCrossChainRecord({ orderKey: payment.orderKey, chain: chainKey_, payTx, buyer, studio });
      onNavigate(crossChainReceiptPath(payment.orderKey, chainKey_, payTx));
    } catch (e) {
      setStepMessage(null);
      setError(formatStellarEscrowError(e, "payment"));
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
              <span className="gr-eyebrow">
                {testStudio ? "Test studio" : `@${handle}`} · 30-day pass
              </span>
              <span className="gr-state" data-state="waiting">Approval required</span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 18 }}>
              10 USDC
            </h1>
            {testStudio && (
              <p className="gr-lead" style={{ fontSize: 13.5, marginBottom: 18 }}>
                This link pays the wallet{" "}
                <span className="gr-mono" style={{ wordBreak: "break-all" }}>{testStudio}</span>, not
                the official @studio. That wallet decides whether to approve it.
              </p>
            )}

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
                <optgroup label="Other chains (new)">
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
                <label htmlFor="gr-evm-payer">Your wallet on {SOURCE_CHAINS[chainKey as EvmChainKey].name}</label>
                <input
                  id="gr-evm-payer"
                  className="gr-input gr-mono"
                  value={connectedWallet ?? ""}
                  readOnly
                  placeholder="Connect your wallet below"
                  autoComplete="off"
                />
              </div>
            )}

            {chain.isStellar && freighterAddress && freighterSession?.isTestnet && !isSameAccountAsStudio && (
              <TestMoney address={freighterAddress} needs="to-pay" />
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
                <dt>Held by</dt>
                <dd>The escrow contract on Stellar</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Your pass</dt>
                <dd>30 days, for this wallet, after approval</dd>
              </div>
            </dl>

            <div className="gr-transfer-notice">
              {chain.isStellar
                ? "Your 10 USDC is held in escrow. If the studio declines, you get it all back. If they don't answer within 24 hours, anyone can send it back to you."
                : `Your 10 USDC is held in escrow on Stellar. If the studio declines or doesn't answer within 24 hours, all of it comes back to this wallet on ${SOURCE_CHAINS[chainKey as EvmChainKey].name}. Moving the payment takes ${SOURCE_CHAINS[chainKey as EvmChainKey].usualWait.fast} and costs up to half a cent more, which goes to Circle.`}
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
                    onClick={() => void handleCrossChainPay()}
                    disabled={
                      submitting ||
                      (Boolean(connectedWallet) && !canPay) ||
                      Boolean(validationError)
                    }
                  >
                    {submitting
                      ? "Waiting for wallet…"
                      : connectedWallet
                        ? `Pay 10 USDC from ${chain.label.split(" (")[0]}`
                        : "Connect your wallet"}
                    <ArrowRightIcon size={16} weight="regular" aria-hidden="true" />
                  </button>
                  {connectedWallet && (
                    <button type="button" className="gr-btn-ghost" onClick={onConnectEvm}>
                      <WalletIcon size={16} weight="regular" aria-hidden="true" />
                      Use another wallet
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
