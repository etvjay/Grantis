import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckIcon } from "@phosphor-icons/react";
import { DropGroup } from "../landing/Drop";
import { Glass } from "../landing/Glass";
import { Link } from "../routing/router";
import { shortAddress } from "./WalletMenu";
import type { Wallets } from "./useWallets";

function Option({
  title,
  body,
  address,
  busy,
  gold,
  onClick,
}: {
  title: string;
  body: string;
  address?: string | null;
  busy?: boolean;
  gold?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ap-option" data-gold={gold || undefined} data-drop={gold ? undefined : ""} disabled={busy} onClick={onClick}>
      <span>
        <strong>{title}</strong>
        <small>{busy ? "Waiting for your wallet…" : address ? `Connected as ${shortAddress(address)}` : body}</small>
      </span>
      {address ? <CheckIcon size={18} aria-hidden="true" /> : <ArrowRightIcon size={18} aria-hidden="true" />}
    </button>
  );
}

/**
 * The room between the street and the studio. One wallet can both sell and buy, so this only ever
 * asks for a wallet. Used at /connect, and in place of the workspace until there is one.
 */
export function ConnectGate({
  side,
  wallets,
  onNavigate,
  onConnected,
}: {
  /** What they came for. A studio needs a wallet on Stellar. */
  side: "studio" | "me" | null;
  wallets: Wallets;
  onNavigate: (to: string) => void;
  /** Where to go once a new wallet connects. In the dashboard's place, the dashboard just appears. */
  onConnected?: () => void;
}) {
  const [busy, setBusy] = useState<"stellar" | "evm" | null>(null);
  const stellar = wallets.stellar?.address ?? null;
  const { evm } = wallets;
  const already = useRef({ stellar, evm });
  const done = useRef(onConnected);
  done.current = onConnected;

  // Coming here with a wallet connected means wanting to add or change one, so only a new one
  // opens the door.
  useEffect(() => {
    const before = already.current;
    if ((stellar && stellar !== before.stellar) || (evm && evm !== before.evm)) done.current?.();
  }, [stellar, evm]);

  // A failed try belongs to this screen. Don't let it follow anyone who moves on.
  const { clearProblem } = wallets;
  useEffect(() => () => clearProblem(), [clearProblem]);

  const connect = async (kind: "stellar" | "evm") => {
    setBusy(kind);
    try {
      await (kind === "stellar" ? wallets.connectStellar() : wallets.connectEvm());
    } finally {
      setBusy(null);
    }
  };
  // Phones have no wallet extensions, so there the test wallet is the way in.
  const phone = window.matchMedia("(pointer: coarse)").matches;
  const test = wallets.stellar?.kind === "test";
  const missing = wallets.problem?.includes("couldn’t find a Stellar wallet");

  const makeOne = (
    <Option
      gold={!stellar && phone}
      title={wallets.testWallets.length ? "Your test wallet" : "Make me a test wallet"}
      body="Nothing to install. Lives in this browser, for test money only"
      address={test ? stellar : null}
      onClick={wallets.takeTestWallet}
    />
  );

  return (
    <main className="ap-gate">
      <Glass radius={32} depth={28} bend={60} blur={7} className="ap-gate-panel">
        <h1>{side === "studio" ? "Run your studio" : side === "me" ? "See your passes" : "Connect a wallet"}</h1>
        <p>
          {side === "studio"
            ? "Connect the wallet you want to be paid in. It’s also how you say yes or no."
            : side === "me"
              ? "Connect the wallet you paid with. You can bring all your wallets together afterwards."
              : "One wallet can run a studio and hold passes."}
        </p>

        <DropGroup className="ap-options">
          {phone && makeOne}
          <Option
            gold={!stellar && !phone}
            title="Stellar wallet"
            body={side === "studio" ? "Freighter, Varial and others" : "Use the one you paid with"}
            address={test ? null : stellar}
            busy={busy === "stellar"}
            onClick={() => void connect("stellar")}
          />
          {!phone && makeOne}
          {side !== "studio" && (
            <Option
              title="Base, Avalanche or Ethereum wallet"
              body="See what you’ve paid for from there"
              address={evm}
              busy={busy === "evm"}
              onClick={() => void connect("evm")}
            />
          )}
          {wallets.signIn && (
            <Option title="Email or passkey" body="Makes a wallet you can use on any device" onClick={wallets.signIn} />
          )}
        </DropGroup>

        {wallets.problem && (
          <p className="ap-problem" role="alert">
            {wallets.problem}{" "}
            {missing && (
              <a href="https://varialwallet.com" target="_blank" rel="noreferrer">
                Get Varial
              </a>
            )}
          </p>
        )}
        {(side === "studio" ? stellar : stellar || evm) && (
          <Link to={side ? `/app/${side}` : "/app"} onNavigate={onNavigate} className="lg-btn lg-btn-gold lg-btn-lg ap-continue">
            Continue
          </Link>
        )}

        <p className="ap-fine">
          Connecting shares your address and can’t move money. Payments and passes are public: anyone who
          knows your address can see them. <Link to="/docs/privacy" onNavigate={onNavigate}>What’s public</Link>
        </p>
        <Link to={`/app/sample/${side ?? "studio"}`} onNavigate={onNavigate} className="ap-look">
          {side === "me" ? "See a sample first" : "Walk around a sample studio first"}
        </Link>
      </Glass>
    </main>
  );
}
