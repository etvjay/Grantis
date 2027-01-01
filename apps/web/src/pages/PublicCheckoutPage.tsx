import { useEffect, useState } from "react";
import { ArrowRightIcon, WarningCircleIcon, WalletIcon } from "@phosphor-icons/react";
import { RouteBreadcrumbs } from "../components/AppHeader";
import { TestMoney } from "../components/TestMoney";
import type { Wallets } from "../app/useWallets";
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
  names,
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
  wallets: Wallets;
}

type Lookup = { state: "checking" | "free" | "unreachable" } | { state: "found"; payTo: string };

/** Finds the wallet behind /@maya. Skipped for @studio, which this site sets itself. */
function useStudioName(name: string | null): { lookup: Lookup; again: () => void } {
  const [lookup, setLookup] = useState<Lookup>({ state: "checking" });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!name) return;
    let live = true;
    setLookup({ state: "checking" });
    names.resolve(name).then(
      (found) => live && setLookup(found ? { state: "found", payTo: found.payTo } : { state: "free" }),
      () => live && setLookup({ state: "unreachable" }),
    );
    return () => {
      live = false;
    };
  }, [name, turn]);
  return { lookup, again: () => setTurn((n) => n + 1) };
}

export function PublicCheckoutPage({
  handle,
  onNavigate,
  connectedWallet,
  freighterAddress,
  freighterSession,
  onConnectEvm,
  onConnectFreighter,
  wallets,
}: PublicCheckoutPageProps) {
  const [chainKey, setChainKey] = useState<CheckoutChainKey>("stellar-testnet");
  const [submitting, setSubmitting] = useState(false);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const official = getConfiguredStudioStellarAddress();
  const named = handle === "studio" ? null : handle;
  const { lookup, again } = useStudioName(named);
  const testStudio = named ? (lookup.state === "found" ? lookup.payTo : null) : readTestStudio();
  const [gift, setGift] = useState(false);
  const [friend, setFriend] = useState("");
  const [preparing, setPreparing] = useState(false);
  const studioConfig = testStudio ? { address: testStudio, reason: null } : official;

  const chain = CHECKOUT_CHAINS.find((c) => c.key === chainKey) ?? CHECKOUT_CHAINS[0];

  const isSameAccountAsStudio = Boolean(
    chain.isStellar &&
      freighterAddress &&
      studioConfig.address &&
      freighterAddress === studioConfig.address,
  );
  const isWrongStellarNetwork = Boolean(
    chain.isStellar && freighterSession && !freighterSession.isTestnet,
  );

  const passFor = chain.isStellar && gift ? friend.trim() : null;
  const friendProblem =
    passFor === null || passFor === ""
      ? null
      : !STELLAR_ADDRESS_RE.test(passFor)
        ? "That isn’t a Stellar wallet address. It starts with G and has 56 characters."
        : passFor === studioConfig.address
          ? "The studio can’t be its own guest. Enter your friend’s wallet."
          : null;
  const friendReady = passFor === null || (passFor !== "" && !friendProblem);
  const usingTestWallet = freighterSession?.kind === "test";

  const canPay = chain.isStellar
    ? friendReady && Boolean(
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
          ? "This is the studio’s own wallet. Pay from a different one."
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
    setStepMessage(usingTestWallet ? "Sending it to Stellar…" : "Waiting for wallet…");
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
        passFor: passFor && passFor !== freighterSession.address ? passFor : undefined,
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

        {named && lookup.state !== "found" ? (
          <div className="gr-plate" data-level="2" style={{ padding: 28 }}>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 10 }}>
              {lookup.state === "checking"
                ? `Looking up @${handle}…`
                : lookup.state === "free"
                  ? `Nobody has @${handle} yet`
                  : "Can’t check right now"}
            </h1>
            <p className="gr-lead" style={{ fontSize: 14.5, marginBottom: 20 }}>
              {lookup.state === "checking"
                ? "Asking Stellar which wallet this name belongs to."
                : lookup.state === "free"
                  ? "If someone sent you this link, check the spelling with them. If you’d like the name, it’s yours to claim."
                  : "Stellar didn’t answer, so we don’t know who would be paid. Nothing has been sent."}
            </p>
            {lookup.state === "free" && (
              <Link to="/app" onNavigate={onNavigate} className="gr-btn-copper">
                Claim a name
              </Link>
            )}
            {lookup.state === "unreachable" && (
              <button type="button" className="gr-btn-copper" onClick={again}>
                Try again
              </button>
            )}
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
                {testStudio && !named ? "Test studio" : `@${handle}`} · 30-day pass
              </span>
              <span className="gr-state" data-state="waiting">Approval required</span>
            </div>
            <h1 className="gr-display gr-display-md" style={{ marginBottom: 18 }}>
              10 USDC
            </h1>
            {testStudio && (
              <p className="gr-lead" style={{ fontSize: 13.5, marginBottom: 18 }}>
                {named ? `@${named} is` : "This link pays"} the wallet{" "}
                <span className="gr-mono" style={{ wordBreak: "break-all" }}>{testStudio}</span>
                {named ? "" : ", not the official @studio"}. That wallet decides whether to approve it.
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

            {chain.isStellar && (
              <div className="gr-field">
                <span id="gr-for" style={{ display: "block", marginBottom: 8 }}>
                  Who is it for?
                </span>
                <div className="ap-for" role="group" aria-labelledby="gr-for">
                  <button type="button" aria-pressed={!gift} onClick={() => setGift(false)}>
                    Me
                  </button>
                  <button type="button" aria-pressed={gift} onClick={() => setGift(true)}>
                    Someone else
                  </button>
                </div>
                {gift && (
                  <div style={{ marginTop: 12 }}>
                    <label htmlFor="gr-friend">Their Stellar wallet</label>
                    <input
                      id="gr-friend"
                      className="gr-input gr-mono"
                      value={friend}
                      onChange={(e) => setFriend(e.target.value)}
                      placeholder="G…"
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={Boolean(friendProblem)}
                      aria-describedby="gr-friend-note"
                    />
                    <p
                      id="gr-friend-note"
                      role={friendProblem ? "alert" : undefined}
                      style={{ margin: "8px 0 0", fontSize: 13.5, color: friendProblem ? "#f4cfc5" : "var(--ink-muted)" }}
                    >
                      {friendProblem ?? "They get the pass. If the studio says no, the money comes back to you."}
                    </p>
                  </div>
                )}
              </div>
            )}

            {chain.isStellar && freighterAddress && freighterSession?.isTestnet && !isSameAccountAsStudio && (
              <TestMoney key={freighterAddress} address={freighterAddress} needs="to-pay" onBusy={setPreparing} />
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
                <dd>30 days, for {gift && chain.isStellar ? "their" : "this"} wallet, after approval</dd>
              </div>
            </dl>

            <div className="gr-transfer-notice">
              {chain.isStellar
                ? "Your 10 USDC is held in escrow. If the studio declines, you get it all back. If they don't answer within 24 hours, anyone can send it back to you."
                : `Your 10 USDC is held in escrow on Stellar. If the studio declines or doesn't answer within 24 hours, all of it comes back to this wallet on ${SOURCE_CHAINS[chainKey as EvmChainKey].name}. Moving the payment takes ${SOURCE_CHAINS[chainKey as EvmChainKey].usualWait.fast} and costs up to half a cent more, which goes to Circle.`}
            </div>

            <p className="gr-public-note">
              This will be public. Anyone who knows your wallet can see what you paid, to which studio, and
              your pass.{" "}
              <Link to="/docs/privacy" onNavigate={onNavigate}>What’s public</Link>
            </p>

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
              {chain.isStellar && !freighterAddress && (
                <button type="button" className="gr-btn-ghost" style={{ order: 1 }} onClick={wallets.takeTestWallet}>
                  No wallet? Use a test one
                </button>
              )}
              {isSameAccountAsStudio && usingTestWallet && (
                <button type="button" className="gr-btn-copper" onClick={() => void wallets.switchTestWallet()}>
                  Pay from your other test wallet
                </button>
              )}
              {chain.isStellar ? (
                <button
                  type="button"
                  className="gr-btn-copper gr-btn-copper-lg"
                  onClick={() => void handleStellarPay()}
                  disabled={
                    submitting ||
                    preparing ||
                    !studioConfig.address ||
                    (Boolean(freighterAddress) && !canPay)
                  }
                >
                  {submitting
                    ? usingTestWallet
                      ? "Paying…"
                      : "Waiting for wallet…"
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
