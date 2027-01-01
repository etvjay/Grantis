import { useEffect, useState } from "react";
import { SOURCE_CHAINS, orderCode, type SourceChain } from "@grantis-stellar/sdk/studio";
import { navigateTo } from "../../routing/router";
import { courierClient } from "../desk/courier";
import { reader } from "../desk/client";
import { openForBuyer } from "../desk/gasless";
import { CopyButton } from "../ui/bits";
import { forgetTravel } from "./travels";

type Stage = "attesting" | "arriving" | "stuck";

/** Follows a payment from another chain until it becomes an order. Safe to close and reopen. */
export function TravelPage({ chain, hash }: { chain: SourceChain; hash: string }) {
  const [stage, setStage] = useState<Stage>("attesting");
  const from = SOURCE_CHAINS[chain];

  useEffect(() => {
    let live = true;
    let timer = 0;
    let failures = 0;
    const step = async () => {
      let wait = 4_000;
      try {
        const found = await openForBuyer(chain, hash);
        if (!live) return;
        if (found?.order) {
          forgetTravel(hash);
          navigateTo(`/r/${found.order}`, true);
          return;
        }
        // If our server can't, this page does it with a throwaway test account.
        const transfer = found ? ({ state: "waiting" } as const) : await reader.getTransfer(chain, hash);
        if (!live) return;
        if (transfer.state === "ready") {
          setStage("arriving");
          const { orderId } = await (await courierClient()).open(chain, transfer);
          forgetTravel(hash);
          if (live) navigateTo(`/r/${orderCode(orderId)}`, true);
          return;
        }
        failures = 0;
        setStage("attesting");
      } catch {
        failures += 1;
        wait = Math.min(30_000, 4_000 * failures);
        if (live && failures >= 3) setStage("stuck");
      }
      if (live) timer = window.setTimeout(() => void step(), wait);
    };
    void step();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [chain, hash]);

  return (
    <main className="ws-public ws-narrow">
      <section className="ws-card ws-travel" role="status">
        <h1 className="ws-h1">{stage === "stuck" ? "Still trying" : stage === "arriving" ? "It’s here. Opening your order" : `Your payment is leaving ${from.name}`}</h1>
        <div className="ws-road" data-stage={stage} aria-hidden="true">
          <span>{from.name.replace(/ .*/, "")}</span>
          <i />
          <span>Stellar</span>
        </div>
        <p>
          {stage === "stuck"
            ? "We can’t reach the network right now. Your money is safe, and nothing is lost if you close this page."
            : stage === "arriving"
              ? "Putting it in the studio’s queue. This takes a few seconds."
              : `Circle moves it to Stellar, which usually takes ${from.usualWait.fast}. You can close this page and come back to the same link.`}
        </p>
        <div className="ws-acts">
          <CopyButton text={window.location.href}>Copy this link</CopyButton>
          <a className="lg-btn lg-btn-sm" href={`${from.explorer}/tx/${hash}`} target="_blank" rel="noreferrer">
            See it on {from.name}
          </a>
        </div>
      </section>
    </main>
  );
}
