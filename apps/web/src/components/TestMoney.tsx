import { useCallback, useEffect, useState } from "react";
import { fundTestWallet, getTestBalances, type TestBalances } from "@grantis-stellar/sdk/escrow";
import { formatStellarEscrowError } from "../state/escrowStore";
import { browserWalletSigner } from "../wallets/escrowClient";

/**
 * Offers to get a Stellar test wallet ready, in one signature: it adds USDC and, for a buyer,
 * swaps some free test XLM for it. Shows nothing once the wallet has what it needs.
 */
export function TestMoney({ address, needs }: { address: string; needs: "to-pay" | "to-receive" }) {
  const [balances, setBalances] = useState<TestBalances | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      setBalances(await getTestBalances(address));
    } catch {
      // Not being able to look isn't a reason to stop someone paying. The payment checks again.
      setBalances(null);
    }
  }, [address]);
  useEffect(() => {
    setProblem(null);
    void check();
  }, [check]);

  const ready = needs === "to-pay" ? Number(balances?.usdc) >= 10 : balances?.acceptsUsdc;
  if (!balances || ready) return null;

  async function prepare() {
    setBusy(true);
    setProblem(null);
    try {
      setBalances(await fundTestWallet(browserWalletSigner(address), needs === "to-pay" ? "20" : "0"));
    } catch (error) {
      setProblem(formatStellarEscrowError(error, "action"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gr-transfer-notice" style={{ display: "grid", gap: 10, justifyItems: "start" }}>
      <span>
        {needs === "to-pay"
          ? `This wallet has ${Number(balances.usdc)} test USDC, and a pass costs 10. We can swap some free test XLM for 20 USDC. It takes one signature.`
          : "This wallet can’t receive USDC yet, so approving an order would fail. Adding USDC takes one signature and costs nothing."}
      </span>
      <button type="button" className="gr-btn-ghost" disabled={busy} onClick={() => void prepare()}>
        {busy ? "Waiting for wallet…" : needs === "to-pay" ? "Get test USDC" : "Set up this wallet"}
      </button>
      {problem && <span role="alert" style={{ color: "#f4cfc5" }}>{problem}</span>}
    </div>
  );
}
