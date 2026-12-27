import { useState } from "react";
import {
  ArrowRightIcon,
  CaretDownIcon,
  GoogleLogoIcon,
  KeyIcon,
  WalletIcon,
} from "@phosphor-icons/react";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import { BrandMark, RouteBreadcrumbs } from "../components/AppHeader";
import { Link } from "../routing/router";

interface ConnectBufferPageProps {
  returnTo: string | null;
  onNavigate: (to: string) => void;
  onConnectEvm: () => void;
  onConnectFreighter: () => Promise<boolean>;
  onPrivyLogin?: () => void;
  onPrivyLogout?: () => void;
  privyAuthenticated?: boolean;
  privyReady?: boolean;
  connectedWallet?: string | null;
}

export function ConnectBufferPage({
  returnTo,
  onNavigate,
  onConnectEvm,
  onConnectFreighter,
  onPrivyLogin,
  onPrivyLogout,
  privyAuthenticated = false,
  privyReady = true,
  connectedWallet = null,
}: ConnectBufferPageProps) {
  const [showWallets, setShowWallets] = useState(true);
  const [connectingFreighter, setConnectingFreighter] = useState(false);
  const privy = getPrivyOnboardingConfig();
  const isStudioTarget = returnTo?.startsWith("/app/studio");

  async function handleFreighterClick() {
    setConnectingFreighter(true);
    try {
      const ok = await onConnectFreighter();
      if (ok) {
        onNavigate(returnTo?.startsWith("/app/studio") ? returnTo : "/app/studio");
      }
    } finally {
      setConnectingFreighter(false);
    }
  }

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Workspace sign in">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <span className="gr-eyebrow" style={{ justifySelf: "center" }}>Workspace access</span>
          <div className="gr-nav-actions">
            <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-ghost">
              /@studio
            </Link>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <RouteBreadcrumbs
          items={[
            { label: "Grantis", to: "/" },
            { label: "Sign in" },
          ]}
          backTo="/"
          backLabel="Back to Grantis"
          onNavigate={onNavigate}
        />

        <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
          <h1 className="gr-display gr-display-md" style={{ marginBottom: 8 }}>
            {isStudioTarget ? "Continue to Studio" : "Open your workspace"}
          </h1>
          <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 22 }}>
            Manage a studio or find all your tickets.
          </p>

          {privy.configured ? (
            <div style={{ marginBottom: 14 }}>
              {privyAuthenticated && connectedWallet ? (
                <div className="gr-tech-note" style={{ marginBottom: 10 }}>
                  <strong>Signed in with Privy:</strong>{" "}
                  <span className="gr-mono">{connectedWallet}</span>
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="gr-btn-copper"
                      onClick={() => onNavigate(returnTo ?? "/app/tickets")}
                    >
                      Continue to workspace
                    </button>
                    {onPrivyLogout && (
                      <button
                        type="button"
                        className="gr-btn-ghost"
                        onClick={onPrivyLogout}
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="gr-connect-option"
                    disabled={!privyReady}
                    onClick={() => {
                      if (onPrivyLogin) onPrivyLogin();
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      <GoogleLogoIcon size={18} weight="regular" aria-hidden="true" />
                      {privyReady
                        ? "Sign in with Email, Google, or Wallet (Privy)"
                        : "Loading Privy…"}
                    </span>
                    <ArrowRightIcon size={15} weight="regular" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="gr-connect-option"
                    disabled={!privyReady}
                    onClick={() => {
                      if (onPrivyLogin) onPrivyLogin();
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      <KeyIcon size={18} weight="regular" aria-hidden="true" />
                      Use a passkey (Privy)
                    </span>
                    <ArrowRightIcon size={15} weight="regular" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="gr-tech-note" style={{ marginBottom: 16 }}>
              <strong>Privy embedded sign-in (Google / email / passkey):</strong> Set{" "}
              <span className="gr-mono">VITE_PRIVY_APP_ID</span> to enable live embedded EVM wallets.
              Studio Stellar signing uses Varial (formerly Freighter).
            </div>
          )}

          <button
            type="button"
            className="gr-connect-option"
            onClick={() => setShowWallets((v) => !v)}
            aria-expanded={showWallets}
            style={{ background: "var(--surface-2)" }}
          >
            <span>Use my wallet</span>
            <CaretDownIcon
              size={15}
              style={{
                transform: showWallets ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 160ms ease",
              }}
              aria-hidden="true"
            />
          </button>

          {showWallets && (
            <div style={{ paddingLeft: 10, marginTop: 8 }}>
              <button
                type="button"
                className="gr-connect-option"
                onClick={() => {
                  onConnectEvm();
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <WalletIcon size={18} weight="regular" aria-hidden="true" />
                  <span>
                    <strong>My tickets</strong> — connect an EVM wallet
                  </span>
                </span>
                <ArrowRightIcon size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="gr-connect-option"
                disabled={connectingFreighter}
                onClick={() => void handleFreighterClick()}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <WalletIcon size={18} weight="regular" aria-hidden="true" />
                  <span>
                    <strong>Manage a studio</strong> —{" "}
                    {connectingFreighter
                      ? "connecting Varial (formerly Freighter)…"
                      : "connect Varial (formerly Freighter)"}
                  </span>
                </span>
                <ArrowRightIcon size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: "1px solid var(--rule)",
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <Link
              to={returnTo ?? "/app/tickets"}
              onNavigate={onNavigate}
              className="gr-btn-copper"
            >
              Explore sample workspace — no sign-in
            </Link>
            <Link
              to="/app/studio"
              onNavigate={onNavigate}
              className="gr-btn-ghost"
            >
              Sample Studio Queue
            </Link>
          </div>
        </div>

        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13.5, color: "var(--ink-secondary)" }}>
          Just want to view a receipt?{" "}
          <Link to="/r" onNavigate={onNavigate} className="gr-inline-link">
            Open a receipt <ArrowRightIcon size={13} aria-hidden="true" />
          </Link>
        </p>
      </main>
    </div>
  );
}
