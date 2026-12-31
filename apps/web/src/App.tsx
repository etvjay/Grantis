import { lazy, Suspense, useEffect, useState } from "react";
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { OverviewLanding } from "./OverviewLanding";
import { RouteBreadcrumbs, WorkspaceHeader } from "./components/AppHeader";
import { RegistryTab } from "./RegistryTab";
import { SplitTicket } from "./SplitTicket";
import { PublicCheckoutPage } from "./pages/PublicCheckoutPage";
import { PublicReceiptLookupPage, PublicReceiptPage } from "./pages/PublicReceiptPage";
import { ConnectBufferPage } from "./pages/ConnectBufferPage";
import {
  BuyerTicketsPage,
  StudioQueuePage,
  StudioSettingsPage,
} from "./pages/WorkspacePages";
import { Link, useAppRoute } from "./routing/router";
import {
  connectEvmWallet,
  findChainByChainId,
  getEthereumProvider,
  type EvmChainKey,
} from "./wallets/evmWallet";
import {
  connectFreighterWallet,
  watchFreighterAccountChanges,
  type FreighterSession,
} from "./wallets/freighterWallet";
import { getPrivyOnboardingConfig } from "./wallets/privyOnboarding";

// Loaded on their own, so the landing page and checkout don't have to carry them.
const DocsPage = lazy(() => import("./pages/DocsPage").then((m) => ({ default: m.DocsPage })));

interface PrivyBridgeProps {
  ready: boolean;
  authenticated: boolean;
  walletAddress: `0x${string}` | null;
  chainIdHex: string | null;
  onLogin: () => void;
  onConnectWallet: () => void;
  onLogout: () => void;
}

function PrivyAppBridge() {
  const { ready, authenticated, login, connectWallet, logout } = usePrivy();
  const { wallets } = useWallets();
  const activeWallet = wallets[0] ?? null;
  const walletAddress =
    activeWallet?.address && activeWallet.address.startsWith("0x")
      ? (activeWallet.address as `0x${string}`)
      : null;
  const rawChainId = activeWallet?.chainId ?? null;
  const chainIdHex = rawChainId
    ? rawChainId.startsWith("eip155:")
      ? `0x${Number(rawChainId.slice(7)).toString(16)}`
      : rawChainId
    : null;

  return (
    <AppContent
      privy={{
        ready,
        authenticated,
        walletAddress,
        chainIdHex,
        onLogin: () => {
          void login();
        },
        onConnectWallet: () => {
          connectWallet();
        },
        onLogout: () => {
          void logout();
        },
      }}
    />
  );
}

export function App() {
  const privyConfig = getPrivyOnboardingConfig();
  if (privyConfig.configured) {
    return <PrivyAppBridge />;
  }
  return <AppContent privy={null} />;
}

function AppContent({ privy }: { privy: PrivyBridgeProps | null }) {
  const { route, navigate } = useAppRoute();
  const [injectedWallet, setInjectedWallet] = useState<`0x${string}` | null>(null);
  const [injectedChainId, setInjectedChainId] = useState<string | null>(null);
  const [freighter, setFreighter] = useState<FreighterSession | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const sourceChain: EvmChainKey = "base-sepolia";

  const connectedWallet = injectedWallet ?? privy?.walletAddress ?? null;
  const connectedChainId = injectedChainId ?? privy?.chainIdHex ?? null;
  const connectedChain = findChainByChainId(connectedChainId);
  const connectedChainLabel = connectedChain?.label ?? null;

  useEffect(() => {
    if (!freighter) return;
    return watchFreighterAccountChanges((next) => {
      if (!next) {
        setFreighter(null);
        setWalletError("You switched accounts. Reconnect.");
        return;
      }
      setFreighter((prev) => {
        if (
          prev &&
          prev.address === next.address &&
          prev.networkPassphrase === next.networkPassphrase
        ) {
          return prev;
        }
        return next;
      });
    });
  }, [Boolean(freighter)]);

  useEffect(() => {
    if (!injectedWallet) return;
    const eth = getEthereumProvider();
    if (!eth?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const first = typeof list[0] === "string" && list[0].startsWith("0x") ? (list[0] as `0x${string}`) : null;
      if (!first) {
        setInjectedWallet(null);
        setInjectedChainId(null);
        setWalletError("You switched accounts. Reconnect.");
        return;
      }
      setInjectedWallet(first);
    };

    const handleChainChanged = (chainId: unknown) => {
      if (typeof chainId === "string" && chainId) {
        setInjectedChainId(chainId);
      }
    };

    eth.on("accountsChanged", handleAccountsChanged);
    eth.on("chainChanged", handleChainChanged);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
      eth.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [Boolean(injectedWallet)]);

  async function handleConnectEvm() {
    setWalletError(null);
    if (privy && privy.ready) {
      privy.onConnectWallet();
      return;
    }
    try {
      const res = await connectEvmWallet(sourceChain);
      setInjectedWallet(res.address);
      setInjectedChainId(res.chainIdHex);
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : "Could not connect EVM wallet.");
    }
  }

  async function handleConnectFreighter(): Promise<boolean> {
    setWalletError(null);
    try {
      const session = await connectFreighterWallet();
      setFreighter(session);
      return true;
    } catch (e) {
      setWalletError(
        e instanceof Error
          ? e.message
          : "Varial (formerly Freighter) extension not detected.",
      );
      return false;
    }
  }

  const walletProps = {
    onNavigate: navigate,
    connectedWallet,
    connectedChainLabel,
    freighterAddress: freighter?.address ?? null,
    freighterSession: freighter,
    onConnectEvm: handleConnectEvm,
    onConnectFreighter: handleConnectFreighter,
  };

  let screen;
  switch (route.kind) {
    case "home":
      screen = <OverviewLanding onNavigate={navigate} />;
      break;
    case "docs":
      screen = (
        <Suspense fallback={<div className="gr-page" />}>
          <DocsPage slug={route.slug} onNavigate={navigate} />
        </Suspense>
      );
      break;
    case "checkout":
      screen = (
        <PublicCheckoutPage
          handle={route.handle}
          onNavigate={navigate}
          connectedWallet={connectedWallet}
          freighterAddress={freighter?.address ?? null}
          freighterSession={freighter}
          onConnectEvm={handleConnectEvm}
          onConnectFreighter={handleConnectFreighter}
        />
      );
      break;
    case "receipt-lookup":
      screen = <PublicReceiptLookupPage onNavigate={navigate} />;
      break;
    case "receipt":
      screen = (
        <PublicReceiptPage
          orderId={route.orderId}
          onNavigate={navigate}
        />
      );
      break;
    case "connect":
      screen = (
        <ConnectBufferPage
          returnTo={route.returnTo}
          onNavigate={navigate}
          onConnectEvm={handleConnectEvm}
          onConnectFreighter={handleConnectFreighter}
          onPrivyLogin={privy?.onLogin}
          onPrivyLogout={privy?.onLogout}
          privyAuthenticated={privy?.authenticated ?? false}
          privyReady={privy?.ready ?? true}
          connectedWallet={connectedWallet}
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
            <WorkspaceHeader workspace="studio" activeSection="ticket" {...walletProps} />
            <main className="gr-app-inner">
              <RouteBreadcrumbs
                items={[
                  { label: "Grantis", to: "/" },
                  { label: "Studio", to: "/app/studio" },
                  { label: "Split Ticket" },
                ]}
                backTo="/app/studio"
                backLabel="Back to Queue"
                onNavigate={navigate}
              />
              <div className="gr-demo-banner">Separate proof · Stellar Testnet only</div>
              <SplitTicket />
            </main>
          </div>
        );
      } else if (route.section === "registry") {
        screen = (
          <div className="gr-app-shell">
            <WorkspaceHeader workspace="studio" activeSection="registry" {...walletProps} />
            <main className="gr-app-inner">
              <RouteBreadcrumbs
                items={[
                  { label: "Grantis", to: "/" },
                  { label: "Studio", to: "/app/studio" },
                  { label: "Handle Registry" },
                ]}
                backTo="/app/studio"
                backLabel="Back to Queue"
                onNavigate={navigate}
              />
              <RegistryTab />
            </main>
          </div>
        );
      } else if (route.section === "settings") {
        screen = <StudioSettingsPage {...walletProps} />;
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
                <Link to="/" onNavigate={navigate} className="gr-btn-copper">
                  Go to overview
                </Link>
                <Link to="/@studio" onNavigate={navigate} className="gr-btn-ghost">
                  Open /@studio
                </Link>
                <Link to="/r" onNavigate={navigate} className="gr-btn-ghost">
                  Open receipt lookup
                </Link>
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
