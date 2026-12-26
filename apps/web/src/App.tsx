import { useState } from "react";
import { OverviewLanding } from "./OverviewLanding";
import { WorkspaceHeader } from "./components/AppHeader";
import { RegistryTab } from "./RegistryTab";
import { SplitTicket } from "./SplitTicket";
import { PublicCheckoutPage } from "./pages/PublicCheckoutPage";
import { PublicReceiptLookupPage, PublicReceiptPage } from "./pages/PublicReceiptPage";
import { ConnectBufferPage } from "./pages/ConnectBufferPage";
import { BuyerTicketsPage, StudioQueuePage } from "./pages/WorkspacePages";
import { useAppRoute } from "./routing/router";
import {
  connectEvmWallet,
  findChainByChainId,
  type EvmChainKey,
} from "./wallets/evmWallet";
import {
  connectFreighterWallet,
  type FreighterSession,
} from "./wallets/freighterWallet";

export function App() {
  const { route, navigate } = useAppRoute();
  const [connectedWallet, setConnectedWallet] = useState<`0x${string}` | null>(null);
  const [connectedChainId, setConnectedChainId] = useState<string | null>(null);
  const [freighter, setFreighter] = useState<FreighterSession | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const sourceChain: EvmChainKey = "base-sepolia";

  const connectedChain = findChainByChainId(connectedChainId);
  const connectedChainLabel = connectedChain?.label ?? null;

  async function handleConnectEvm() {
    setWalletError(null);
    try {
      const res = await connectEvmWallet(sourceChain);
      setConnectedWallet(res.address);
      setConnectedChainId(res.chainIdHex);
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : "Could not connect EVM wallet.");
    }
  }

  async function handleConnectFreighter() {
    setWalletError(null);
    try {
      const session = await connectFreighterWallet();
      setFreighter(session);
    } catch (e) {
      setWalletError(
        e instanceof Error
          ? e.message
          : "Varial (formerly Freighter) extension not detected.",
      );
    }
  }

  const walletProps = {
    onNavigate: navigate,
    connectedWallet,
    connectedChainLabel,
    freighterAddress: freighter?.address ?? null,
    onConnectEvm: handleConnectEvm,
    onConnectFreighter: handleConnectFreighter,
  };

  let screen;
  switch (route.kind) {
    case "home":
      screen = <OverviewLanding onNavigate={navigate} />;
      break;
    case "checkout":
      screen = (
        <PublicCheckoutPage
          handle={route.handle}
          onNavigate={navigate}
          connectedWallet={connectedWallet}
          onConnectEvm={handleConnectEvm}
        />
      );
      break;
    case "receipt-lookup":
      screen = <PublicReceiptLookupPage onNavigate={navigate} />;
      break;
    case "receipt":
      screen = <PublicReceiptPage orderId={route.orderId} onNavigate={navigate} />;
      break;
    case "connect":
      screen = (
        <ConnectBufferPage
          returnTo={route.returnTo}
          onNavigate={navigate}
          onConnectEvm={handleConnectEvm}
          onConnectFreighter={handleConnectFreighter}
        />
      );
      break;
    case "app-tickets":
      screen = <BuyerTicketsPage {...walletProps} />;
      break;
    case "app-studio":
      if (route.section === "ticket") {
        screen = (
          <div className="gr-app-shell">
            <WorkspaceHeader workspace="studio" {...walletProps} />
            <main className="gr-app-inner">
              <div className="gr-demo-banner">Separate proof · Stellar Testnet only</div>
              <SplitTicket />
            </main>
          </div>
        );
      } else if (route.section === "registry") {
        screen = (
          <div className="gr-app-shell">
            <WorkspaceHeader workspace="studio" {...walletProps} />
            <main className="gr-app-inner">
              <RegistryTab ungrantedPaidCount={1} />
            </main>
          </div>
        );
      } else {
        screen = <StudioQueuePage {...walletProps} />;
      }
      break;
    case "app-resolve":
      screen = null;
      break;
    default:
      screen = (
        <div className="gr-page">
          <main className="gr-surface-narrow">
            <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
              <span className="gr-eyebrow">404 · Page not found</span>
              <h1 className="gr-display gr-display-md" style={{ margin: "10px 0 12px" }}>
                We couldn&rsquo;t find that route.
              </h1>
              <p className="gr-lead" style={{ fontSize: 14, marginBottom: 18 }}>
                Try the main overview, the sample checkout at <span className="gr-mono">/@studio</span>,
                or the receipt lookup at <span className="gr-mono">/r</span>.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="gr-btn-copper" onClick={() => navigate("/")}>
                  Go to overview
                </button>
                <button type="button" className="gr-btn-ghost" onClick={() => navigate("/@studio")}>
                  Open /@studio
                </button>
              </div>
            </div>
          </main>
        </div>
      );
      break;
  }

  return (
    <>
      {walletError && (
        <div
          role="alert"
          style={{
            position: "fixed",
            bottom: 16,
            right: 16,
            zIndex: 80,
            maxWidth: 360,
            padding: "10px 14px",
            borderRadius: 8,
            background: "#342020",
            border: "1px solid rgba(255,172,167,0.35)",
            color: "#ffaca7",
            fontSize: 12.5,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <span>{walletError}</span>
          <button
            type="button"
            onClick={() => setWalletError(null)}
            style={{
              background: "none",
              border: "none",
              color: "#ffaca7",
              cursor: "pointer",
              fontSize: 14,
            }}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}
      {screen}
    </>
  );
}
