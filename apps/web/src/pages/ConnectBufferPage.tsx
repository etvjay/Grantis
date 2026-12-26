import { useState } from "react";
import {
  ArrowRightIcon,
  CaretDownIcon,
  GoogleLogoIcon,
  KeyIcon,
  WalletIcon,
} from "@phosphor-icons/react";
import { getPrivyOnboardingConfig } from "../wallets/privyOnboarding";
import { BrandMark } from "../components/AppHeader";

interface ConnectBufferPageProps {
  returnTo: string | null;
  onNavigate: (to: string) => void;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

export function ConnectBufferPage({
  returnTo,
  onNavigate,
  onConnectEvm,
  onConnectFreighter,
}: ConnectBufferPageProps) {
  const [showWallets, setShowWallets] = useState(true);
  const privy = getPrivyOnboardingConfig();
  const isStudioTarget = returnTo?.startsWith("/app/studio");

  return (
    <div className="gr-page">
      <header className="gr-nav-wrap">
        <nav className="gr-nav" aria-label="Workspace sign in">
          <button type="button" className="gr-brand" onClick={() => onNavigate("/")}>
            <BrandMark />
            Grantis
          </button>
          <span className="gr-eyebrow" style={{ justifySelf: "center" }}>Workspace access</span>
          <div className="gr-nav-actions">
            <button type="button" className="gr-btn-ghost" onClick={() => onNavigate("/@studio")}>
              /@studio
            </button>
          </div>
        </nav>
      </header>

      <main className="gr-surface-narrow">
        <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
          <h1 className="gr-display gr-display-md" style={{ marginBottom: 8 }}>
            {isStudioTarget ? "Continue to Studio" : "Open your workspace"}
          </h1>
          <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 22 }}>
            Manage a studio or find all your tickets.
          </p>

          {privy.configured ? (
            <div style={{ marginBottom: 14 }}>
              <button
                type="button"
                className="gr-connect-option"
                onClick={() => onNavigate(returnTo ?? "/app/tickets")}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <GoogleLogoIcon size={18} weight="regular" aria-hidden="true" />
                  Continue with Google (Privy)
                </span>
                <ArrowRightIcon size={15} weight="regular" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="gr-connect-option"
                onClick={() => onNavigate(returnTo ?? "/app/tickets")}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <KeyIcon size={18} weight="regular" aria-hidden="true" />
                  Use a passkey
                </span>
                <ArrowRightIcon size={15} weight="regular" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="gr-tech-note" style={{ marginBottom: 16 }}>
              <strong>Privy embedded sign-in (Google / email / passkey):</strong> Requires{" "}
              <span className="gr-mono">VITE_PRIVY_APP_ID</span> and is inactive in this static
              preview. Use a wallet below or explore the sample workspace.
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
                  onNavigate("/app/tickets");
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
                onClick={() => {
                  onConnectFreighter();
                  onNavigate("/app/studio");
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <WalletIcon size={18} weight="regular" aria-hidden="true" />
                  <span>
                    <strong>Manage a studio</strong> — connect Varial (formerly Freighter)
                  </span>
                </span>
                <ArrowRightIcon size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--rule)", display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="gr-btn-copper"
              onClick={() => onNavigate(returnTo ?? "/app/tickets")}
            >
              Explore sample workspace — no sign-in
            </button>
            <button
              type="button"
              className="gr-btn-ghost"
              onClick={() => onNavigate("/app/studio")}
            >
              Sample Studio Queue
            </button>
          </div>
        </div>

        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13.5, color: "var(--ink-secondary)" }}>
          Just want to view a receipt?{" "}
          <button type="button" className="gr-inline-link" onClick={() => onNavigate("/r")}>
            Open a receipt <ArrowRightIcon size={13} aria-hidden="true" />
          </button>
        </p>
      </main>
    </div>
  );
}
