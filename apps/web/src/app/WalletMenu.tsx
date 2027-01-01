import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Link } from "../routing/router";
import type { Wallets } from "./useWallets";

export const shortAddress = (address: string) =>
  address.length > 14 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;

function WalletRow({
  name,
  address,
  onConnect,
  onForget,
}: {
  name: string;
  address: string | null;
  onConnect: () => void;
  onForget: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address ?? "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // The browser said no. The address is still on screen.
    }
  };
  return (
    <div className="ap-wallet-row">
      <span>
        {name}
        <strong>{address ? shortAddress(address) : "Not connected"}</strong>
      </span>
      {address ? (
        <span className="ap-wallet-acts">
          <button type="button" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" onClick={onForget}>
            Disconnect
          </button>
        </span>
      ) : (
        <span className="ap-wallet-acts">
          <button type="button" onClick={onConnect}>
            Connect
          </button>
        </span>
      )}
    </div>
  );
}

export function WalletMenu({ wallets, onNavigate }: { wallets: Wallets; onNavigate: (to: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const main = wallets.stellar?.address ?? wallets.evm;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const go = (to: string) => {
    setOpen(false);
    onNavigate(to);
  };

  return (
    <div className="ap-wallet" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="ap-wallet-pill"
        aria-expanded={open}
        aria-controls="ap-wallet-menu"
        aria-label={main ? `Wallet ${shortAddress(main)}` : "Wallet, not connected"}
        onClick={() => setOpen((v) => !v)}
      >
        {main ? (
          <>
            <i aria-hidden="true" />
            <span>{shortAddress(main)}</span>
          </>
        ) : (
          <span>{wallets.restoring ? "Looking…" : "Wallet"}</span>
        )}
        <CaretDownIcon size={12} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="ap-wallet-menu"
            className="lg-menu ap-wallet-menu"
            initial={{ opacity: 0, scaleY: 0.4, scaleX: 0.82, y: -12 }}
            animate={{ opacity: 1, scaleY: 1, scaleX: 1, y: 0 }}
            exit={{ opacity: 0, scaleY: 0.6, scaleX: 0.9, y: -8 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          >
            <WalletRow
              name={wallets.stellar?.kind === "test" ? "Stellar, test wallet in this browser" : "Stellar"}
              address={wallets.stellar?.address ?? null}
              onConnect={() => void wallets.connectStellar()}
              onForget={wallets.forgetStellar}
            />
            <WalletRow
              name="Base, Avalanche or Ethereum"
              address={wallets.evm}
              onConnect={() => void wallets.connectEvm()}
              onForget={wallets.forgetEvm}
            />
            {wallets.testWallets
              .filter((address) => address !== wallets.stellar?.address)
              .map((address) => (
                <button
                  key={address}
                  type="button"
                  onClick={() => {
                    wallets.switchTestWallet(address);
                    setOpen(false);
                  }}
                >
                  Switch to test wallet {shortAddress(address)}
                </button>
              ))}
            {wallets.stellar && !wallets.stellar.isTestnet && (
              <p className="ap-wallet-warn">Your Stellar wallet isn’t on Testnet. Switch it before you pay or approve.</p>
            )}
            <hr />
            <Link to="/app/studio" onNavigate={go}>
              Studio
            </Link>
            <Link to="/app/me" onNavigate={go}>
              My passes
            </Link>
            <Link to="/r" onNavigate={go}>
              Find a receipt
            </Link>
            <Link to="/app/sample/studio" onNavigate={go}>
              Sample studio
            </Link>
            <Link to="/docs" onNavigate={go}>
              Docs
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
