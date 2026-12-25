import { useCallback, useEffect, useState } from "react";

interface MerchantRow {
  handle: string;
  activeVersion: number;
  payoutAccountG: string;
  routerContractId: string;
  passContractAddress: string;
  netDueEvmUnits: string;
  netDueStellarUnits: string;
}

interface PolicyRow {
  policyId: string;
  merchantHandle: string;
  allowedRouteHash: string;
  allowedDurationSeconds: number;
  dailyGrantCap: number;
  expiresAt: string;
  revoked: boolean;
}

interface RouteRow {
  id: string;
  sourceChain: string;
  destinationChain: string;
  asset: string;
  action: string;
  status: string;
  bridge: string;
  expectedFeeNote: string;
  recoveryOwner: string;
}

export function RegistryTab({
  ungrantedPaidCount,
}: {
  ungrantedPaidCount: number;
}) {
  const [merchants, setMerchants] = useState<MerchantRow[]>([]);
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [operatorToken, setOperatorToken] = useState("");

  const authHeaders = (): Record<string, string> =>
    operatorToken.trim()
      ? { "content-type": "application/json", authorization: `Bearer ${operatorToken.trim()}` }
      : { "content-type": "application/json" };

  const [newHandle, setNewHandle] = useState("@pilot");
  const [newPayoutG, setNewPayoutG] = useState(
    "GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5"
  );
  const [newRouterId, setNewRouterId] = useState(
    "CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD"
  );
  const [newPassAddr, setNewPassAddr] = useState(
    "0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389"
  );

  const loadAll = useCallback(async () => {
    try {
      const [mRes, pRes, rRes] = await Promise.all([
        fetch("/v1/merchants"),
        fetch("/v1/policies"),
        fetch("/v1/routes"),
      ]);
      const [mData, pData, rData] = await Promise.all([
        mRes.json(),
        pRes.json(),
        rRes.json(),
      ]);
      setMerchants(mData.merchants ?? []);
      setPolicies(pData.policies ?? []);
      setRoutes(rData.routes ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load registry");
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSaveMerchant() {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/v1/merchants", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          handle: newHandle,
          payoutAccountG: newPayoutG,
          routerContractId: newRouterId,
          passContractAddress: newPassAddr,
          updatedBy: "registry_ui",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save merchant");
      setMsg(`Saved ${data.handle} v${data.version}`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function handleDisableMerchant(handle: string) {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/v1/merchants/${encodeURIComponent(handle)}/disable`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Disable failed");
      setMsg(`Disabled ${data.handle}`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Disable failed");
    }
  }

  async function handleRevokePolicy(policyId: string) {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/v1/policies/${encodeURIComponent(policyId)}/revoke`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Revoke failed");
      setMsg(`Revoked policy ${data.policyId}`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Revoke failed");
    }
  }

  return (
    <div>
      {ungrantedPaidCount > 0 && (
        <div className="card" style={{ borderColor: "#f59e0b" }}>
          <strong style={{ color: "#f59e0b" }}>
            Alert: {ungrantedPaidCount} paid order{ungrantedPaidCount === 1 ? "" : "s"} awaiting
            grant or delivery
          </strong>
          <p className="muted" style={{ marginBottom: 0 }}>
            Review Studio Queue before authorizing. Paid is not granted.
          </p>
        </div>
      )}

      {err && (
        <div className="card">
          <div className="error">Error: {err}</div>
        </div>
      )}
      {msg && (
        <div className="card">
          <div className="muted">{msg}</div>
        </div>
      )}

      <div className="card">
        <h2>Merchant-Managed IDs (Versioned)</h2>
        <label htmlFor="op-token" className="muted" style={{ fontSize: 12 }}>
          Operator API Token (in-memory only, sent on mutations when server sets OPERATOR_API_TOKEN)
        </label>
        <input
          id="op-token"
          type="password"
          value={operatorToken}
          onChange={(e) => setOperatorToken(e.target.value)}
          placeholder="Optional Bearer token"
        />
        {merchants.length === 0 ? (
          <p className="muted">No active merchants found.</p>
        ) : (
          merchants.map((m) => (
            <div key={m.handle} className="row" style={{ alignItems: "center", gap: 12 }}>
              <div>
                <strong>{m.handle}</strong> <span className="badge paid">v{m.activeVersion}</span>
                <div className="mono muted" style={{ fontSize: 12 }}>
                  Payout: {m.payoutAccountG}
                </div>
              </div>
              <button
                className="secondary"
                type="button"
                onClick={() => handleDisableMerchant(m.handle)}
              >
                Disable
              </button>
            </div>
          ))
        )}
        <h3 style={{ marginTop: 16 }}>Create or Rotate Handle</h3>
        <input value={newHandle} onChange={(e) => setNewHandle(e.target.value)} placeholder="@handle" />
        <input value={newPayoutG} onChange={(e) => setNewPayoutG(e.target.value)} placeholder="G..." />
        <input value={newRouterId} onChange={(e) => setNewRouterId(e.target.value)} placeholder="C..." />
        <input value={newPassAddr} onChange={(e) => setNewPassAddr(e.target.value)} placeholder="0x..." />
        <button className="primary" type="button" onClick={handleSaveMerchant}>
          Save Merchant Version
        </button>
      </div>

      <div className="card">
        <h2>Scoped Delegation Policies</h2>
        {policies.length === 0 ? (
          <p className="muted">No delegation policies configured.</p>
        ) : (
          policies.map((p) => (
            <div key={p.policyId} className="row" style={{ alignItems: "center" }}>
              <div>
                <strong>{p.merchantHandle}</strong>{" "}
                <span className={`badge ${p.revoked ? "in_review" : "paid"}`}>
                  {p.revoked ? "revoked" : `cap ${p.dailyGrantCap}/day`}
                </span>
                <div className="mono muted" style={{ fontSize: 12 }}>
                  {p.policyId} · exp {p.expiresAt.slice(0, 10)}
                </div>
              </div>
              {!p.revoked && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() => handleRevokePolicy(p.policyId)}
                >
                  Revoke
                </button>
              )}
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2>Route Support Matrix</h2>
        {routes.map((r) => (
          <div key={r.id} className="row" style={{ flexDirection: "column", alignItems: "flex-start" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <strong>
                {r.sourceChain} → {r.destinationChain} ({r.asset})
              </strong>
              <span className="badge paid">{r.status}</span>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Action: {r.action} · Bridge: {r.bridge} · Recovery: {r.recoveryOwner}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              {r.expectedFeeNote}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
