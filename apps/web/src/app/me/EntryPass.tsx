import { useEffect, useState } from "react";
import { makeEntryCode, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { useDesk } from "../desk/Desk";
import { sampleEntrySecret } from "../desk/sample";
import { nowSeconds } from "../desk/text";
import { ActButton, Problem, Qr } from "../ui/bits";
import { Link } from "../../routing/router";
import { deviceKey, entrySecret } from "./entryKeys";

const FRESH_SECONDS = 20;

/** The code for the door. It changes every 20 seconds, and only this device can make it. */
export function EntryPass({ order }: { order: StudioOrder }) {
  const { mine, me, sample, read, act, go, to } = useDesk();
  const person = mine.data?.person ?? null;
  const secret = sample ? sampleEntrySecret() : person ? entrySecret(person.address, person.entryKey) : null;
  const [time, setTime] = useState(nowSeconds);
  useEffect(() => {
    if (!secret) return;
    const timer = window.setInterval(() => setTime(nowSeconds()), FRESH_SECONDS * 1000);
    const wake = () => document.visibilityState === "visible" && setTime(nowSeconds());
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [secret]);

  // Keeps the screen awake while someone queues.
  useEffect(() => {
    if (!secret) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request("screen").then((l) => (lock = l), () => {});
    return () => void lock?.release().catch(() => {});
  }, [secret]);

  if (secret) {
    const code = makeEntryCode(secret, read.contractId, order.id, time);
    return (
      <div className="ws-entry">
        <Qr text={`${window.location.origin}/e#${code}`} label="Your entry code. Show it at the door." />
        <div className="ws-entry-time" key={time} style={{ animationDuration: `${FRESH_SECONDS}s` }} aria-hidden="true" />
        <p>Show this at the door. It changes every 20 seconds, so a screenshot won’t work.</p>
      </div>
    );
  }

  const mineAlready = person !== null;
  return (
    <div className="ws-entry ws-entry-off">
      <h3>{mineAlready ? "Your codes are on another device" : "Get your entry code"}</h3>
      <p>
        {!me
          ? "Entry codes need a Grantis ID. Sign in with email, a Stellar wallet or a test wallet, then link the wallet you paid with."
          : mineAlready
            ? "Only one device can show them at a time. Move them here, and the other one stops working."
            : "This phone makes the code, and nobody else’s can. Turning it on takes one signature and costs nothing."}
      </p>
      {me ? (
        <ActButton
          id="entry"
          kind="gold"
          doing="Turning it on…"
          onClick={() =>
            void act("entry", (c) => (person ? c.setEntryKey(person.address, deviceKey(person.address)) : c.savePerson({ entryKey: deviceKey(me) })), { sound: "approve" })
          }
        >
          {mineAlready ? "Use this device instead" : "Turn on entry codes here"}
        </ActButton>
      ) : (
        <Link to={to("/app/me/id")} onNavigate={go} className="lg-btn lg-btn-gold">
          Set up your ID
        </Link>
      )}
      <Problem for="entry" />
    </div>
  );
}
