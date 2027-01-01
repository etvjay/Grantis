import { lazy, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { usePrivy, useWallets as usePrivyWallets } from "@privy-io/react-auth";
import { useCreateWallet, useSignRawHash } from "@privy-io/react-auth/extended-chains";
import { AnimatePresence, motion } from "motion/react";
import { XIcon } from "@phosphor-icons/react";
import { OverviewLanding } from "./OverviewLanding";
import { AppShell } from "./app/AppShell";
import { ConnectGate } from "./app/ConnectGate";
import { BuyerPasses, SampleOrders, StudioOrders } from "./app/Dashboard";
import { dashboardApps } from "./app/dockApps";
import { useWallets, type PrivyBridge } from "./app/useWallets";
import { PublicCheckoutPage } from "./pages/PublicCheckoutPage";
import { PublicReceiptLookupPage, PublicReceiptPage } from "./pages/PublicReceiptPage";
import { Link, useAppRoute } from "./routing/router";
import { setEmailSigner } from "./wallets/escrowClient";
import { signWithHash } from "./wallets/hashSigner";
import { setEmbeddedProvider, type Eip1193Provider } from "./wallets/evmWallet";
import { getPrivyOnboardingConfig } from "./wallets/privyOnboarding";

// Loaded on their own, so the landing page and checkout don't have to carry them.
const DocsPage = lazy(() => import("./pages/DocsPage").then((m) => ({ default: m.DocsPage })));

function PrivyAppBridge() {
  const { ready, authenticated, user, login, connectWallet, logout } = usePrivy();
  const { createWallet } = useCreateWallet();
  const { signRawHash } = useSignRawHash();
  const { wallets } = usePrivyWallets();
  const wallet = wallets[0];
  const address = wallet?.address.startsWith("0x") ? (wallet.address as `0x${string}`) : null;
  const rawChain = wallet?.chainId ?? null;
  const chainIdHex = rawChain?.startsWith("eip155:") ? `0x${Number(rawChain.slice(7)).toString(16)}` : rawChain;
  const isEmbedded = wallet?.walletClientType === "privy";

  // Someone who signs in with email gets a Stellar wallet, so they can buy and sell with nothing to
  // install. Signing in again finds the same one.
  const stellarAddress =
    user?.linkedAccounts
      .map((account) => account as { type: string; chainType?: string; address?: string })
      .find((account) => account.type === "wallet" && account.chainType === "stellar")?.address ?? null;
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || !authenticated) asked.current = false;
    else if (!stellarAddress && !asked.current) {
      asked.current = true;
      // If this fails, the Ethereum-style wallet Privy makes still works for paying from other chains.
      void createWallet({ chainType: "stellar" }).catch(() => {});
    }
  }, [ready, authenticated, stellarAddress, createWallet]);

  const signer = useRef(signRawHash);
  signer.current = signRawHash;
  useEffect(() => {
    if (!stellarAddress) return;
    setEmailSigner({
      address: stellarAddress,
      sign: (xdr, passphrase) =>
        signWithHash(xdr, passphrase, stellarAddress, async (hash) => {
          const { signature } = await signer.current({ address: stellarAddress, chainType: "stellar", hash });
          return signature;
        }),
    });
    return () => setEmailSigner(null);
  }, [stellarAddress]);

  // Wallets made by email sign-in can only be reached through Privy.
  useEffect(() => {
    if (!wallet || !isEmbedded) return;
    let live = true;
    void wallet.getEthereumProvider().then((provider) => {
      if (live) setEmbeddedProvider(provider as unknown as Eip1193Provider);
    });
    return () => {
      live = false;
      setEmbeddedProvider(null);
    };
    // `wallet` is a new object on every render; its address says when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, isEmbedded]);

  const bridge = useMemo<PrivyBridge>(
    () => ({
      ready,
      authenticated,
      walletAddress: address,
      chainIdHex,
      stellarAddress,
      login: () => login(),
      connectWallet: () => connectWallet(),
      logout: () => void logout(),
    }),
    [ready, authenticated, address, chainIdHex, stellarAddress, login, connectWallet, logout],
  );
  return <AppContent privy={bridge} />;
}

export function App() {
  return getPrivyOnboardingConfig().configured ? <PrivyAppBridge /> : <AppContent privy={null} />;
}

function NotFound({ navigate }: { navigate: (to: string) => void }) {
  return (
    <main className="ap-board">
      <header className="ap-head">
        <div>
          <h1>There’s nothing here</h1>
          <p>The link may be old, or missing a piece.</p>
        </div>
      </header>
      <div className="ap-quiet">
        <div className="lg-row">
          <Link to="/" onNavigate={navigate} className="lg-btn lg-btn-gold">
            Go to the start
          </Link>
          <Link to="/r" onNavigate={navigate} className="lg-btn">
            Find a receipt
          </Link>
          <Link to="/docs" onNavigate={navigate} className="lg-btn">
            Read the docs
          </Link>
        </div>
      </div>
    </main>
  );
}

function AppContent({ privy }: { privy: PrivyBridge | null }) {
  const { route, navigate, pathname } = useAppRoute();
  const wallets = useWallets(privy);
  const stellar = wallets.stellar?.address ?? null;
  const connected = Boolean(stellar || wallets.evm);
  const atGate =
    route.kind === "connect" || (route.kind === "app" && !route.sample && !connected);

  // Only Stellar wallets can sell. Anyone who arrives with another kind came to see what they bought.
  const cameFromGate = useRef(false);
  useEffect(() => {
    if (cameFromGate.current && route.kind === "app" && !atGate && !route.sample && !stellar && route.tab === "orders") {
      navigate("/app/passes", true);
    }
    cameFromGate.current = atGate;
  });

  if (route.kind === "home") return <OverviewLanding onNavigate={navigate} />;
  if (route.kind === "docs") {
    return (
      <Suspense fallback={<div className="gr-page" />}>
        <DocsPage slug={route.slug} onNavigate={navigate} />
      </Suspense>
    );
  }

  const inApp = route.kind === "app" || route.kind === "connect";
  const tab = route.kind === "app" && !atGate ? route.tab : null;

  let page: ReactNode;
  switch (route.kind) {
    case "app":
      page = route.sample ? (
        <SampleOrders side={route.tab === "orders" ? "studio" : "buyer"} connected={connected} onNavigate={navigate} />
      ) : atGate ? (
        // A wallet from last time is about to open the door, so don't show the gate for a blink.
        wallets.restoring ? null : (
          <ConnectGate wallets={wallets} onNavigate={navigate} />
        )
      ) : route.tab === "orders" ? (
        <StudioOrders wallets={wallets} onNavigate={navigate} />
      ) : (
        <BuyerPasses wallets={wallets} onNavigate={navigate} />
      );
      break;
    case "connect":
      page = (
        <ConnectGate
          wallets={wallets}
          onNavigate={navigate}
          onConnected={() => navigate(route.returnTo ?? "/app")}
        />
      );
      break;
    case "checkout":
      page = (
        <PublicCheckoutPage
          handle={route.handle}
          onNavigate={navigate}
          connectedWallet={wallets.evm}
          freighterAddress={stellar}
          freighterSession={wallets.stellar}
          onConnectEvm={() => void wallets.connectEvm()}
          onConnectFreighter={() => void wallets.connectStellar()}
          wallets={wallets}
        />
      );
      break;
    case "receipt-lookup":
      page = <PublicReceiptLookupPage onNavigate={navigate} />;
      break;
    case "receipt":
      page = <PublicReceiptPage orderId={route.orderId} onNavigate={navigate} wallets={wallets} />;
      break;
    default:
      page = <NotFound navigate={navigate} />;
  }

  return (
    <>
      <AppShell
        wallets={wallets}
        onNavigate={navigate}
        scene={atGate ? "threshold" : "inside"}
        tab={inApp ? tab : undefined}
        dock={
          tab && route.kind === "app"
            ? dashboardApps({ tab, sample: route.sample, studio: stellar, onNavigate: navigate })
            : undefined
        }
        pageKey={atGate ? "gate" : pathname}
      >
        {page}
      </AppShell>
      <AnimatePresence>
        {wallets.problem && !atGate && (
          <motion.div
            className="ap-toast"
            role="alert"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
          >
            <span>{wallets.problem}</span>
            <button type="button" onClick={wallets.clearProblem} aria-label="Dismiss">
              <XIcon size={16} aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
