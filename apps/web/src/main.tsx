import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PrivyProvider } from "@privy-io/react-auth";
import { avalancheFuji, baseSepolia, sepolia } from "viem/chains";
import "geist/css/sans.css";
import "geist/css/mono.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./styles.css";
import "./overview.css";
import { App } from "./App";
import { Crashed } from "./components/Crashed";
import { getPrivyOnboardingConfig } from "./wallets/privyOnboarding";

const privy = getPrivyOnboardingConfig();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Crashed>
      {privy.configured && privy.appId ? (
        <PrivyProvider
          appId={privy.appId}
          {...(privy.clientId ? { clientId: privy.clientId } : {})}
          config={{
            loginMethods: ["email", "google", "passkey", "wallet"],
            appearance: {
              theme: "#12110e",
              accentColor: "#e8d2ad",
              walletList: ["detected_ethereum_wallets", "metamask", "coinbase_wallet", "rabby_wallet"],
            },
            defaultChain: baseSepolia,
            supportedChains: [baseSepolia, avalancheFuji, sepolia],
            embeddedWallets: {
              ethereum: {
                createOnLogin: "users-without-wallets",
              },
            },
          }}
        >
          <App />
        </PrivyProvider>
      ) : (
        <App />
      )}
    </Crashed>
  </StrictMode>
);
