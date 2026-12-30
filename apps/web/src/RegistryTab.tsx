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

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

const REGISTRY_UNAVAILABLE_MESSAGE = "The registry can't be loaded right now.";

async function readJsonSafe<T>(res: Response, fallbackLabel: string): Promise<T> {
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) {
    console.error(
      `[Registry] ${fallbackLabel} returned non-JSON response (HTTP ${res.status}). Check VITE_API_BASE_URL.`
    );
    throw new Error(REGISTRY_UNAVAILABLE_MESSAGE);
  }
  return (await res.json()) as T;
}

export function RegistryTab() {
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
    "CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO"
  );
  const [newPassAddr, setNewPassAddr] = useState(
    "0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5"
  );

  const loadAll = useCallback(async () => {
    setErr(null);
    try {
      const [mRes, pRes, rRes] = await Promise.all([
        fetch(apiUrl("/v1/merchants"), { headers: { accept: "application/json" } }),
        fetch(apiUrl("/v1/policies"), { headers: { accept: "application/json" } }),
        fetch(apiUrl("/v1/routes"), { headers: { accept: "application/json" } }),
      ]);
      const [mData, pData, rData] = await Promise.all([
        readJsonSafe<{ merchants?: MerchantRow[] }>(mRes, "Merchants API"),
        readJsonSafe<{ policies?: PolicyRow[] }>(pRes, "Policies API"),
        readJsonSafe<{ routes?: RouteRow[] }>(rRes, "Routes API"),
      ]);
      setMerchants(mData.merchants ?? []);
      setPolicies(pData.policies ?? []);
      setRoutes(rData.routes ?? []);
    } catch (e) {
      console.error("[Registry] failed to load:", e);
      setErr(REGISTRY_UNAVAILABLE_MESSAGE);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveMerchant() {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(apiUrl("/v1/merchants"), {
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
      const data = await readJsonSafe<{ error?: string; handle?: string; version?: number }>(
        res,
        "Save merchant API"
      );
      if (!res.ok) throw new Error(data.error ?? "Failed to save merchant");
      setMsg(`Saved ${data.handle} v${data.version}`);
      await loadAll();
    } catch (e) {
      console.error("[Registry] save merchant failed:", e);
      setErr(e instanceof Error && e.message && !e.message.includes("Failed to fetch") ? e.message : REGISTRY_UNAVAILABLE_MESSAGE);
    }
  }

  async function handleDisableMerchant(handle: string) {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(apiUrl(`/v1/merchants/${encodeURIComponent(handle)}/disable`), {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await readJsonSafe<{ error?: string; handle?: string }>(
        res,
        "Disable merchant API"
      );
      if (!res.ok) throw new Error(data.error ?? "Disable failed");
      setMsg(`Disabled ${data.handle}`);
      await loadAll();
    } catch (e) {
      console.error("[Registry] disable merchant failed:", e);
      setErr(e instanceof Error && e.message && !e.message.includes("Failed to fetch") ? e.message : REGISTRY_UNAVAILABLE_MESSAGE);
    }
  }

  async function handleRevokePolicy(policyId: string) {
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(apiUrl(`/v1/policies/${encodeURIComponent(policyId)}/revoke`), {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await readJsonSafe<{ error?: string; policyId?: string }>(
        res,
        "Revoke policy API"
      );
      if (!res.ok) throw new Error(data.error ?? "Revoke failed");
      setMsg(`Revoked policy ${data.policyId}`);
      await loadAll();
    } catch (e) {
      console.error("[Registry] revoke policy failed:", e);
      setErr(e instanceof Error && e.message && !e.message.includes("Failed to fetch") ? e.message : REGISTRY_UNAVAILABLE_MESSAGE);
    }
  }

  const hasOperatorToken = operatorToken.trim().length > 0;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {err && (
        <div
          className="gr-plate"
          role="alert"
          style={{
            padding: "14px 18px",
            borderColor: "#8a4b3f",
            background: "#1c1311",
            color: "#f4cfc5",
            fontSize: 13.5,
          }}
        >
          {err}
        </div>
      )}
      {msg && (
        <div
          className="gr-plate"
          role="status"
          style={{
            padding: "14px 18px",
            borderColor: "rgba(148, 210, 168, 0.32)",
            background: "#132319",
            color: "#94d2a8",
            fontSize: 13.5,
          }}
        >
          {msg}
        </div>
      )}

      <section className="gr-plate" data-level="1" style={{ padding: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <span className="gr-eyebrow">Registry</span>
          <h2 className="gr-display" style={{ fontSize: 24, marginTop: 6, color: "#f4efe6" }}>
            Merchant-Managed IDs (Versioned)
          </h2>
        </div>

        <div className="gr-field">
          <label htmlFor="op-token">
            Operator API Token (in-memory only, sent on mutations when server sets OPERATOR_API_TOKEN)
          </label>
          <input
            id="op-token"
            type="password"
            className="gr-input gr-mono"
            value={operatorToken}
            onChange={(e) => setOperatorToken(e.target.value)}
            placeholder="Enter operator Bearer token to unlock edits"
          />
          {!hasOperatorToken && (
            <span style={{ fontSize: 12, color: "var(--gr-ink-dim)" }}>
              Read-only mode. Enter an operator token to show Save, Disable, and Revoke actions.
            </span>
          )}
        </div>

        <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
          {merchants.length === 0 ? (
            <p className="gr-body" style={{ fontSize: 14 }}>
              No active merchants found.
            </p>
          ) : (
            merchants.map((m) => (
              <div
                key={m.handle}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  padding: "12px 14px",
                  border: "1px solid var(--gr-rule)",
                  background: "var(--gr-surface-inset)",
                  borderRadius: "2px",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ color: "var(--gr-ink)" }}>{m.handle}</strong>
                    <span className="gr-state" data-state="settled">
                      v{m.activeVersion}
                    </span>
                  </div>
                  <div
                    className="gr-mono"
                    style={{
                      fontSize: 12,
                      color: "var(--gr-ink-muted)",
                      marginTop: 4,
                      overflowWrap: "anywhere",
                    }}
                  >
                    Payout: {m.payoutAccountG}
                  </div>
                </div>
                {hasOperatorToken && (
                  <button
                    className="gr-btn-ghost"
                    type="button"
                    onClick={() => handleDisableMerchant(m.handle)}
                  >
                    Disable
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--gr-rule)" }}>
          <h3 className="gr-display" style={{ fontSize: 19, marginBottom: 14, color: "#f4efe6" }}>
            Create or Rotate Handle
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <div className="gr-field" style={{ marginBottom: 0 }}>
              <label htmlFor="reg-handle">Handle</label>
              <input
                id="reg-handle"
                className="gr-input gr-mono"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="@handle"
              />
            </div>
            <div className="gr-field" style={{ marginBottom: 0 }}>
              <label htmlFor="reg-payout">Payout account (Stellar)</label>
              <input
                id="reg-payout"
                className="gr-input gr-mono"
                value={newPayoutG}
                onChange={(e) => setNewPayoutG(e.target.value)}
                placeholder="G..."
              />
            </div>
            <div className="gr-field" style={{ marginBottom: 0 }}>
              <label htmlFor="reg-router">Router contract (Stellar)</label>
              <input
                id="reg-router"
                className="gr-input gr-mono"
                value={newRouterId}
                onChange={(e) => setNewRouterId(e.target.value)}
                placeholder="C..."
              />
            </div>
            <div className="gr-field" style={{ marginBottom: 0 }}>
              <label htmlFor="reg-pass">Pass contract (EVM)</label>
              <input
                id="reg-pass"
                className="gr-input gr-mono"
                value={newPassAddr}
                onChange={(e) => setNewPassAddr(e.target.value)}
                placeholder="0x..."
              />
            </div>
          </div>
          {hasOperatorToken && (
            <div style={{ marginTop: 14 }}>
              <button className="gr-btn-copper" type="button" onClick={handleSaveMerchant}>
                Save Merchant Version
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="gr-plate" data-level="1" style={{ padding: 24 }}>
        <h2 className="gr-display" style={{ fontSize: 22, marginBottom: 14, color: "#f4efe6" }}>
          Scoped Delegation Policies
        </h2>
        {policies.length === 0 ? (
          <p className="gr-body" style={{ fontSize: 14 }}>
            No delegation policies configured.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {policies.map((p) => (
              <div
                key={p.policyId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  padding: "12px 14px",
                  border: "1px solid var(--gr-rule)",
                  background: "var(--gr-surface-inset)",
                  borderRadius: "2px",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ color: "var(--gr-ink)" }}>{p.merchantHandle}</strong>
                    <span className="gr-state" data-state={p.revoked ? "closed" : "active"}>
                      {p.revoked ? "revoked" : `cap ${p.dailyGrantCap}/day`}
                    </span>
                  </div>
                  <div
                    className="gr-mono"
                    style={{
                      fontSize: 12,
                      color: "var(--gr-ink-muted)",
                      marginTop: 4,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {p.policyId} · exp {p.expiresAt.slice(0, 10)}
                  </div>
                </div>
                {!p.revoked && hasOperatorToken && (
                  <button
                    className="gr-btn-ghost"
                    type="button"
                    onClick={() => handleRevokePolicy(p.policyId)}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="gr-plate" data-level="1" style={{ padding: 24 }}>
        <h2 className="gr-display" style={{ fontSize: 22, marginBottom: 14, color: "#f4efe6" }}>
          Route Support Matrix
        </h2>
        {routes.length === 0 ? (
          <p className="gr-body" style={{ fontSize: 14 }}>
            No routes loaded.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {routes.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "grid",
                  gap: 6,
                  padding: "12px 14px",
                  border: "1px solid var(--gr-rule)",
                  background: "var(--gr-surface-inset)",
                  borderRadius: "2px",
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ color: "var(--gr-ink)" }}>
                    {r.sourceChain} → {r.destinationChain} ({r.asset})
                  </strong>
                  <span className="gr-state" data-state="settled">
                    {r.status}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--gr-ink-muted)" }}>
                  Action: {r.action} · Bridge: {r.bridge} · Recovery: {r.recoveryOwner}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--gr-ink-dim)" }}>
                  {r.expectedFeeNote}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
