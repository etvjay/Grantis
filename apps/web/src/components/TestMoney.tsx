import { useCallback, useEffect, useRef, useState } from "react";
import { fundTestWallet, getTestBalances, type TestBalances } from "@grantis-stellar/sdk/escrow";
import { formatStellarEscrowError } from "../state/escrowStore";
import { browserWalletSigner } from "../wallets/escrowClient";
import { readyTestWallet, testWalletSecret } from "../wallets/testWallet";

/**
 * Offers to get a Stellar test wallet ready, in one signature: it adds USDC and, for a buyer,
 * swaps some free test XLM for it. Shows nothing once the wallet has what it needs. A test wallet in
 * this browser has nobody to ask, so it gets ready by itself.
 */
export function TestMoney({
  address,
  needs,
  onBusy,
}: {
  address: string;
  needs: "to-pay" | "to-receive";
  onBusy?: (busy: boolean) => void;
}) {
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

  const automatic = testWalletSecret(address) !== null;
  const ready = needs === "to-pay" ? Number(balances?.usdc) >= 10 : balances?.acceptsUsdc;
  const tried = useRef("");
  useEffect(() => {
    if (!automatic || !balances || ready || tried.current === address) return;
    tried.current = address; // Once. After a failure, the button is there to try again.
    void prepare();
  });

  async function prepare() {
    setBusy(true);
    onBusy?.(true);
    setProblem(null);
    try {
      const usdc = needs === "to-pay" ? "20" : "0";
      setBalances(await (automatic ? readyTestWallet(address, usdc) : fundTestWallet(browserWalletSigner(address), usdc)));
    } catch (error) {
      setProblem(formatStellarEscrowError(error, "action"));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }

  if (!balances || ready) return null;
  if (automatic && busy) {
    return (
      <div className="gr-transfer-notice" role="status">
        {needs === "to-pay" ? "Getting your test wallet 20 USDC. This takes about 10 seconds…" : "Getting your test wallet ready to be paid…"}
      </div>
    );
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
