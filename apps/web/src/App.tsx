import { useCallback, useEffect, useState } from "react";
import { RegistryTab } from "./RegistryTab";
import { SplitTicket } from "./SplitTicket";
import {
  enrollStudioPasskey,
  isWebAuthnSupported,
  signApprovalChallengeWithPasskey,
  type PasskeyAssertion,
  type PasskeyEnrollment,
} from "./passkey";

interface Receipt {
  id: string;
  orderKey: string;
  routeHash: string;
  merchantHandle: string;
  buyerFujiWallet: string;
  invoice: {
    invoiceTag: string;
    invoiceMuxedM: string;
    netDueEvmUnits: string;
    netDueStellarUnits: string;
    passDurationSeconds: number;
    expiresAt: string;
  };
  payment: {
    status: string;
    fujiBurnTxHash: string | null;
    fujiBurnExplorerUrl: string | null;
    stellarForwardTxHash: string | null;
    stellarForwardExplorerUrl: string | null;
    stellarSettledAmount: string | null;
    settlementRef: string | null;
    reviewReason: string | null;
  };
  grant: {
    status: string;
    stellarApprovalTxHash: string | null;
    stellarApprovalExplorerUrl: string | null;
    fujiGrantTxHash: string | null;
    fujiGrantExplorerUrl: string | null;
    fujiGrantBlock: number | null;
    passExpiresAt: string | null;
  };
}

interface BurnParams {
  amount: string;
  destinationDomain: number;
  mintRecipient: string;
  destinationCaller: string;
  burnToken: string;
  maxFee: string;
  minFinalityThreshold: number;
  hookData: string;
}

interface AccessResponse {
  active?: boolean;
  expiresAt?: string | null;
  checkedBlock?: number;
  error?: string;
  detail?: string;
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

const PAYMENT_STEPS = ["awaiting_payment", "confirming", "paid"];
const GRANT_STEPS = [
  "not_ready",
  "awaiting_approval",
  "approval_submitted",
  "delivery_pending",
  "granted",
];

function getEthereum(): Eip1193Provider | undefined {
  return (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button className="secondary" type="button" onClick={handleCopy} style={{ padding: "4px 10px" }}>
      {copied ? "Copied" : label}
    </button>
  );
}

function TrackSteps({ steps, current }: { steps: string[]; current: string }) {
  const idx = steps.indexOf(current);
  return (
    <div className="steps">
      {steps.map((step, i) => (
        <span
          key={step}
          className={`step ${i === idx ? "current" : i < idx && idx !== -1 ? "done" : ""}`}
        >
          {step}
        </span>
      ))}
    </div>
  );
}

function useCountdown(iso: string | null) {
  const [remaining, setRemaining] = useState<string>("");
  useEffect(() => {
    if (!iso) {
      setRemaining("");
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((Date.parse(iso) - Date.now()) / 1000));
      const m = Math.floor(diff / 60);
      const s = diff % 60;
      setRemaining(diff === 0 ? "Expired" : `${m}m ${s.toString().padStart(2, "0")}s remaining`);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [iso]);
  return remaining;
}

export function App() {
  const [tab, setTab] = useState<"checkout" | "receipt" | "ticket" | "studio" | "registry">("checkout");
  const [wallet, setWallet] = useState("0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a");
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [siweStatus, setSiweStatus] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<Receipt | null>(null);
  const [receiptToken, setReceiptToken] = useState<string | null>(null);
  const [burnParams, setBurnParams] = useState<BurnParams | null>(null);
  const [lookupId, setLookupId] = useState("");
  const [burnTxInput, setBurnTxInput] = useState("");
  const [approvalTxMap, setApprovalTxMap] = useState<Record<string, string>>({});
  const [challengeMap, setChallengeMap] = useState<Record<string, Record<string, unknown>>>({});
  const [passkey, setPasskey] = useState<PasskeyEnrollment | null>(null);
  const [assertionMap, setAssertionMap] = useState<Record<string, PasskeyAssertion>>({});
  const [orders, setOrders] = useState<Receipt[]>([]);
  const [accessState, setAccessState] = useState<{ status: number; body: AccessResponse } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const deadlineText = useCountdown(activeReceipt?.invoice.expiresAt ?? null);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/v1/orders");
      const data = await res.json();
      setOrders(data.orders ?? []);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    if (tab === "studio") loadOrders();
  }, [tab, loadOrders]);

  async function handleConnectWallet() {
    setError(null);
    const eth = getEthereum();
    if (!eth) {
      setError("No EIP-1193 browser wallet detected. You can still paste a Fuji wallet address.");
      return;
    }
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      if (accounts[0]) {
        setConnectedWallet(accounts[0]);
        setWallet(accounts[0]);
      }
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0xa869" }], // Avalanche Fuji 43113
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wallet connection failed");
    }
  }

  async function handleSiweSignIn() {
    setError(null);
    setSiweStatus(null);
    const eth = getEthereum();
    if (!eth || !connectedWallet) {
      setError("Connect a browser wallet first to sign the EIP-4361 login challenge.");
      return;
    }
    try {
      const chRes = await fetch("/v1/auth/siwe/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          wallet: connectedWallet,
          domain: window.location.host,
          uri: window.location.origin,
        }),
      });
      const ch = await chRes.json();
      if (!chRes.ok) throw new Error(ch.error ?? "Challenge failed");
      const sig = (await eth.request({
        method: "personal_sign",
        params: [ch.message, connectedWallet],
      })) as string;
      const verRes = await fetch("/v1/auth/siwe/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nonce: ch.nonce, signature: sig }),
      });
      const ver = await verRes.json();
      if (!verRes.ok) throw new Error(ver.error ?? "Verification failed");
      setSiweStatus(`Verified ${ver.wallet.slice(0, 10)}...`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "SIWE failed");
    }
  }

  async function handleCreateOrder() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/v1/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ buyerFujiWallet: wallet.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create order");
      setActiveReceipt(data.order);
      setReceiptToken(data.receiptToken ?? null);
      setBurnParams(data.depositForBurnWithHook);
      setLookupId(data.order.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitBurnTx() {
    if (!activeReceipt) return;
    setError(null);
    try {
      const res = await fetch(`/v1/orders/${activeReceipt.id}/payment-tx`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ txHash: burnTxInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to submit burn tx");
      setActiveReceipt(data.order);
      setTab("receipt");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    }
  }

  async function handleLookupReceipt() {
    setError(null);
    try {
      const res = await fetch(`/v1/orders/${encodeURIComponent(lookupId.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Order not found");
      setActiveReceipt(data.order);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lookup failed");
    }
  }

  async function handleCheckAccess(addr: string) {
    setAccessState(null);
    const res = await fetch(`/v1/access/${encodeURIComponent(addr.trim())}`);
    const body = (await res.json()) as AccessResponse;
    setAccessState({ status: res.status, body });
  }

  async function handleRequestChallenge(orderId: string) {
    setError(null);
    try {
      const res = await fetch(`/v1/orders/${orderId}/approval-challenge`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Challenge rejected");
      setChallengeMap((prev) => ({ ...prev, [orderId]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Challenge failed");
    }
  }

  async function handleEnrollPasskey() {
    setError(null);
    try {
      const enrolled = await enrollStudioPasskey("@studio operator");
      setPasskey(enrolled);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Passkey enrollment failed");
    }
  }

  async function handleSignWithPasskey(orderId: string) {
    const ch = challengeMap[orderId];
    if (!ch) return;
    setError(null);
    try {
      const assertion = await signApprovalChallengeWithPasskey({
        credentialId: passkey?.credentialId,
        challengePayload: ch,
      });
      setAssertionMap((prev) => ({ ...prev, [orderId]: assertion }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Passkey signing failed");
    }
  }

  async function handleSubmitApproval(orderId: string) {
    setError(null);
    const txHash = (approvalTxMap[orderId] ?? "").trim();
    try {
      const res = await fetch(`/v1/orders/${orderId}/approval-tx`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ txHash }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Approval rejected");
      setActiveReceipt(data.order);
      await loadOrders();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Approval failed");
    }
  }

  return (
    <div className="container">
      <header className="header">
        <div className="brand">
          <h1>Grantis</h1>
          <p>
            10 USDC on Avalanche Fuji &rarr; @studio on Stellar Testnet &rarr; 30-day pass via
            Axelar GMP. <strong>Paid is not granted.</strong>
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button className="secondary" type="button" onClick={handleConnectWallet}>
            {connectedWallet ? `Fuji: ${connectedWallet.slice(0, 8)}...` : "Connect Fuji Wallet"}
          </button>
          <nav className="tabs">
            <button
              className={`tab ${tab === "checkout" ? "active" : ""}`}
              onClick={() => setTab("checkout")}
            >
              Checkout
            </button>
            <button
              className={`tab ${tab === "ticket" ? "active" : ""}`}
              onClick={() => setTab("ticket")}
            >
              Split Ticket
            </button>
            <button
              className={`tab ${tab === "receipt" ? "active" : ""}`}
              onClick={() => setTab("receipt")}
            >
              Receipt
            </button>
            <button
              className={`tab ${tab === "studio" ? "active" : ""}`}
              onClick={() => setTab("studio")}
            >
              Studio Queue
            </button>
            <button
              className={`tab ${tab === "registry" ? "active" : ""}`}
              onClick={() => setTab("registry")}
            >
              Registry
            </button>
          </nav>
        </div>
      </header>

      {error && (
        <div className="card">
          <div className="error">Error: {error}</div>
        </div>
      )}

      {tab === "checkout" && (
        <>
          <div className="card" style={{ borderColor: "#64748b" }}>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              <strong>Public Testnet Notice:</strong> Payment and pass activity is visible on
              public test networks. Someone who knows your wallet may infer this purchase or
              membership. Use a dedicated test wallet; do not enter personal information.
            </p>
          </div>

          <div className="card">
            <h2>1. Create Frozen-Terms Invoice (10.00 USDC)</h2>
            <label htmlFor="buyer-wallet">Avalanche Fuji beneficiary wallet</label>
            <input
              id="buyer-wallet"
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              placeholder="0x..."
            />
            <button className="primary" onClick={handleCreateOrder} disabled={loading}>
              {loading ? "Creating..." : "Create Order & Invoice M-Address"}
            </button>
          </div>

          {activeReceipt && burnParams && (
            <div className="card">
              <div className="row" style={{ borderBottom: "none", paddingBottom: 0 }}>
                <h2 style={{ margin: 0 }}>2. Burn Parameters (Circle CCTP V2 Standard)</h2>
                {deadlineText && <span className="badge confirming">{deadlineText}</span>}
              </div>
              <div className="row">
                <span className="muted">Order ID</span>
                <span className="mono" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {activeReceipt.id} <CopyButton value={activeReceipt.id} />
                </span>
              </div>
              {receiptToken && (
                <div className="row">
                  <span className="muted">Receipt Token (save once)</span>
                  <span className="mono" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {receiptToken.slice(0, 14)}... <CopyButton value={receiptToken} />
                  </span>
                </div>
              )}
              <div className="row">
                <span className="muted">Invoice M-Address</span>
                <span className="mono" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {activeReceipt.invoice.invoiceMuxedM.slice(0, 18)}...{" "}
                  <CopyButton value={activeReceipt.invoice.invoiceMuxedM} />
                </span>
              </div>
              <div className="row">
                <span className="muted">Exact Net Due</span>
                <span className="mono">
                  10 USDC ({burnParams.amount} Fuji / {activeReceipt.invoice.netDueStellarUnits}{" "}
                  Stellar)
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
                <CopyButton
                  value={JSON.stringify(burnParams, null, 2)}
                  label="Copy depositForBurnWithHook JSON"
                />
              </div>
              <pre>{JSON.stringify(burnParams, null, 2)}</pre>

              <label htmlFor="burn-tx">Submit Avalanche Fuji burn transaction hash</label>
              <input
                id="burn-tx"
                value={burnTxInput}
                onChange={(e) => setBurnTxInput(e.target.value)}
                placeholder="0x..."
              />
              <button className="primary" onClick={handleSubmitBurnTx}>
                Record Burn Tx &amp; Open Receipt
              </button>
            </div>
          )}
        </>
      )}

      {tab === "receipt" && (
        <>
          <div className="card">
            <h2>Reopenable Two-Track Receipt</h2>
            <label htmlFor="lookup-id">Order ID</label>
            <input
              id="lookup-id"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="ord_..."
            />
            <button className="primary" onClick={handleLookupReceipt}>
              Load Receipt
            </button>
          </div>

          {activeReceipt && (
            <div className="grid-2">
              <div className="card">
                <h2>
                  Track 1: Payment{" "}
                  <span className={`badge ${activeReceipt.payment.status}`}>
                    {activeReceipt.payment.status}
                  </span>
                </h2>
                <TrackSteps steps={PAYMENT_STEPS} current={activeReceipt.payment.status} />
                <div className="row">
                  <span className="muted">Invoice M-Address</span>
                  <span className="mono">{activeReceipt.invoice.invoiceMuxedM.slice(0, 16)}...</span>
                </div>
                <div className="row">
                  <span className="muted">Fuji Burn Tx</span>
                  <span className="mono">
                    {activeReceipt.payment.fujiBurnExplorerUrl ? (
                      <a
                        href={activeReceipt.payment.fujiBurnExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {activeReceipt.payment.fujiBurnTxHash?.slice(0, 14)}...
                      </a>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Stellar Forward Tx</span>
                  <span className="mono">
                    {activeReceipt.payment.stellarForwardExplorerUrl ? (
                      <a
                        href={activeReceipt.payment.stellarForwardExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {activeReceipt.payment.stellarForwardTxHash?.slice(0, 14)}...
                      </a>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Settlement Ref</span>
                  <span className="mono">
                    {activeReceipt.payment.settlementRef
                      ? `${activeReceipt.payment.settlementRef.slice(0, 18)}...`
                      : "—"}
                  </span>
                </div>
                {activeReceipt.payment.reviewReason && (
                  <p className="error">Review reason: {activeReceipt.payment.reviewReason}</p>
                )}
              </div>

              <div className="card">
                <h2>
                  Track 2: Grant{" "}
                  <span className={`badge ${activeReceipt.grant.status}`}>
                    {activeReceipt.grant.status}
                  </span>
                </h2>
                <TrackSteps steps={GRANT_STEPS} current={activeReceipt.grant.status} />
                <div className="row">
                  <span className="muted">Beneficiary</span>
                  <span className="mono">{activeReceipt.buyerFujiWallet}</span>
                </div>
                <div className="row">
                  <span className="muted">Stellar Approval Tx</span>
                  <span className="mono">
                    {activeReceipt.grant.stellarApprovalExplorerUrl ? (
                      <a
                        href={activeReceipt.grant.stellarApprovalExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {activeReceipt.grant.stellarApprovalTxHash?.slice(0, 14)}...
                      </a>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Fuji Grant Tx</span>
                  <span className="mono">
                    {activeReceipt.grant.fujiGrantExplorerUrl ? (
                      <a
                        href={activeReceipt.grant.fujiGrantExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {activeReceipt.grant.fujiGrantTxHash?.slice(0, 14)}...
                      </a>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Pass Expires</span>
                  <span className="mono">{activeReceipt.grant.passExpiresAt ?? "—"}</span>
                </div>
              </div>
            </div>
          )}

          <div className="card">
            <h2>Live Avalanche Fuji Access Check (SIWE + Direct Read)</h2>
            <p className="muted">
              Reads <code>PaidGrantedPass.getPass(wallet)</code> directly. On RPC failure returns{" "}
              <code>503 access_unavailable</code> (never <code>false</code>).
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button
                className="secondary"
                type="button"
                onClick={() =>
                  handleCheckAccess(activeReceipt ? activeReceipt.buyerFujiWallet : wallet)
                }
              >
                Check Live Pass Status
              </button>
              <button className="secondary" type="button" onClick={handleSiweSignIn}>
                Sign In With Fuji Wallet (SIWE)
              </button>
              {siweStatus && <span className="badge paid">{siweStatus}</span>}
              {accessState && (
                <span
                  className={`badge ${
                    accessState.status === 503
                      ? "in_review"
                      : accessState.body.active
                        ? "granted"
                        : "expired"
                  }`}
                >
                  {accessState.status === 503
                    ? "Unavailable (503)"
                    : accessState.body.active
                      ? "Pass Active"
                      : "No Active Pass"}
                </span>
              )}
            </div>
            {accessState && (
              <pre>
                {`HTTP ${accessState.status}\n${JSON.stringify(accessState.body, null, 2)}`}
              </pre>
            )}
          </div>
        </>
      )}

      {tab === "studio" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>Studio Operator Queue</h2>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                className="secondary"
                type="button"
                onClick={handleEnrollPasskey}
                disabled={!isWebAuthnSupported()}
              >
                {passkey ? `Passkey: ${passkey.credentialId.slice(0, 10)}...` : "Enroll Studio Passkey"}
              </button>
              <button className="secondary" onClick={loadOrders}>
                Refresh
              </button>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            Passkey assertions bind to the frozen order challenge (ES256 / secp256r1). Stellar Smart Account Kit on-chain verification is marked unaudited upstream.
          </p>
          {orders.length === 0 ? (
            <p className="muted">No orders yet. Create one in Checkout.</p>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="card" style={{ background: "var(--bg)" }}>
                <div className="row">
                  <strong className="mono">{order.id}</strong>
                  <div>
                    <span className={`badge ${order.payment.status}`}>
                      pay: {order.payment.status}
                    </span>{" "}
                    <span className={`badge ${order.grant.status}`}>
                      grant: {order.grant.status}
                    </span>
                  </div>
                </div>
                <div className="row">
                  <span className="muted">Invoice M-Address</span>
                  <span className="mono">{order.invoice.invoiceMuxedM}</span>
                </div>
                <div className="row">
                  <span className="muted">Beneficiary</span>
                  <span className="mono">{order.buyerFujiWallet}</span>
                </div>
                {order.payment.status === "paid" && order.grant.status === "awaiting_approval" ? (
                  <div style={{ marginTop: 10 }}>
                    <button
                      className="secondary"
                      type="button"
                      onClick={() => handleRequestChallenge(order.id)}
                    >
                      1. Prepare Approval Challenge
                    </button>
                    {Boolean(challengeMap[order.id]) && (
                      <>
                        <pre>{JSON.stringify(challengeMap[order.id], null, 2)}</pre>
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => handleSignWithPasskey(order.id)}
                          disabled={!isWebAuthnSupported()}
                        >
                          2. Sign Challenge with Passkey (WebAuthn)
                        </button>
                      </>
                    )}
                    {Boolean(assertionMap[order.id]) && (
                      <pre>
                        {JSON.stringify(
                          {
                            passkeyCredentialId: assertionMap[order.id].credentialId,
                            challengeDigestHex: assertionMap[order.id].challengeDigestHex,
                            signaturePreview: `${assertionMap[order.id].signature.slice(0, 24)}...`,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                    <label style={{ marginTop: 10 }}>3. Stellar passkey approval tx hash</label>
                    <input
                      value={approvalTxMap[order.id] ?? ""}
                      onChange={(e) =>
                        setApprovalTxMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="64-char hex tx hash"
                    />
                    <button className="primary" onClick={() => handleSubmitApproval(order.id)}>
                      Submit Approval Tx
                    </button>
                  </div>
                ) : (
                  <p className="muted" style={{ marginBottom: 0 }}>
                    {order.payment.status !== "paid"
                      ? "Approval locked until exact Stellar settlement is confirmed."
                      : `Grant track: ${order.grant.status}`}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "ticket" && <SplitTicket />}

      {tab === "registry" && (
        <RegistryTab
          ungrantedPaidCount={
            orders.filter((o) => o.payment.status === "paid" && o.grant.status !== "granted").length
          }
        />
      )}
    </div>
  );
}
