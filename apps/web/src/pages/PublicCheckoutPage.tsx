import { useState } from "react";
import { ArrowRightIcon, WalletIcon } from "@phosphor-icons/react";
import { CHAIN_META, createSimulatedOrder, type DemoOrder } from "../state/demoOrders";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { Link } from "../routing/router";

interface PublicCheckoutPageProps {
  handle: string;
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  onConnectEvm: () => void;
}

export function PublicCheckoutPage({
  handle,
  onNavigate,
  connectedWallet,
  onConnectEvm,
}: PublicCheckoutPageProps) {
  const [chainKey, setChainKey] = useState<DemoOrder["sourceChainKey"]>("base-sepolia");
  const [recipient, setRecipient] = useState(connectedWallet ?? "0x71C9...4F2A");
  const privy = getPrivyOnboardingConfig();
  const chain = CHAIN_META[chainKey];

  const isKnownStudio = handle === "studio" || handle === "pilot";

  function handleSimulatePay() {
    const order = createSimulatedOrder({
      handle,
      buyerWallet: connectedWallet ?? recipient.trim(),
      sourceChainKey: chainKey,
    });
    onNavigate(`/r/${order.orderId}`);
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
              Open receipt
            </Link>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 4 }}>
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
            Testnet only · no real funds
          </div>
        </div>

        {!isKnownStudio ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              No active checkout for @{handle}.
            </h1>
            <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
              This handle is not claimed in the preview registry. Try the sample studio checkout at{" "}
              <span className="gr-mono">/@studio</span>.
            </p>
            <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">
              Open /@studio
            </Link>
          </div>
        ) : (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 6 }}>
              <span className="gr-eyebrow">@{handle} · 30-day studio pass</span>
              <span className="gr-state" data-state="waiting">Approval required</span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 18 }}>
              10.000000 test USDC
            </h1>

            <div className="gr-field">
              <label htmlFor="gr-chain-select">Pay on (EVM testnet)</label>
              <select
                id="gr-chain-select"
                className="gr-select"
                value={chainKey}
                onChange={(e) => setChainKey(e.target.value as DemoOrder["sourceChainKey"])}
              >
                <option value="base-sepolia">Base Sepolia (Chain ID 84532)</option>
                <option value="fuji">Avalanche Fuji (Chain ID 43113)</option>
                <option value="ethereum-sepolia">Ethereum Sepolia (Chain ID 11155111)</option>
              </select>
            </div>

            <div className="gr-field">
              <label htmlFor="gr-recipient">Pass recipient on Avalanche Fuji</label>
              <input
                id="gr-recipient"
                className="gr-input gr-mono"
                value={connectedWallet ?? recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x..."
              />
            </div>

            <dl className="gr-receipt-dl" style={{ marginTop: 16 }}>
              <div className="gr-receipt-dl-row">
                <dt>Studio pass</dt>
                <dd className="gr-mono gr-tabular">10.000000 test USDC</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Network fee</dt>
                <dd style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                  Separate estimate in {chain.gasAsset}
                </dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Merchant receives on</dt>
                <dd>Stellar Testnet (10.0000000 USDC)</dd>
              </div>
              <div className="gr-receipt-dl-row">
                <dt>Pass delivered on</dt>
                <dd>Avalanche Fuji after approval</dd>
              </div>
            </dl>

            <div className="gr-transfer-notice">
              <strong>Transfer first, approval later:</strong> You&rsquo;re sending 10 test USDC now.
              Your pass is not active until @{handle} approves and delivery on Avalanche Fuji is
              verified. No automatic refund is implied in this prototype.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button type="button" className="gr-btn-copper gr-btn-copper-lg" onClick={handleSimulatePay}>
                Simulate payment · create pending receipt
                <ArrowRightIcon size={16} weight="regular" aria-hidden="true" />
              </button>
              <button type="button" className="gr-btn-ghost" onClick={onConnectEvm}>
                <WalletIcon size={16} weight="regular" aria-hidden="true" />
                {connectedWallet
                  ? `Connected: ${connectedWallet.slice(0, 6)}…${connectedWallet.slice(-4)}`
                  : "Connect EVM wallet"}
              </button>
              {!privy.configured && (
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-muted)", textAlign: "center" }}>
                  Email/Google sign-in via Privy requires <span className="gr-mono">VITE_PRIVY_APP_ID</span>{" "}
                  (inactive in this static preview).
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
