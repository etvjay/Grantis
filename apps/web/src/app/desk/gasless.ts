import { useEffect, useState } from "react";
import { GRANTIS_API_URL } from "@grantis-stellar/sdk/escrow";
import { deliverRefund, grantisPaysFees } from "@grantis-stellar/sdk/studio";

const own = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
/** The public Grantis API, unless this copy of the site uses another. */
const api = own ? { apiUrl: own } : {};

/** Pays a buyer's Stellar network fee. If it can't, their own wallet does. */
export const feeSponsor = grantisPaysFees(api);

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const going = new Map<number, Promise<boolean>>();

/**
 * Gets a refund back to the chain it was paid from, without anyone pressing a button. Circle takes
 * a little while to sign, so it keeps asking. False means we couldn't, and the buyer can still
 * collect it. The server also looks for refunds on its own, in case this page is closed.
 */
export function bringRefundHome(orderId: number): Promise<boolean> {
  const already = going.get(orderId);
  if (already) return already;
  const trip = (async () => {
    for (let tries = 0, failures = 0; tries < 30 && failures < 2; tries++) {
      const { state } = await deliverRefund(orderId, api).catch(() => ({ state: "unavailable" as const }));
      if (state === "sent" || state === "delivered") return true;
      if (state === "unavailable") failures++;
      await pause(4_000);
    }
    return false;
  })();
  going.set(orderId, trip);
  // Let a later visit try again.
  void trip.then((ok) => ok || going.delete(orderId));
  return trip;
}

interface Cover {
  /** Buyers' network fees on Stellar. */
  stellar: boolean;
  /** Getting refunds back to other chains. */
  refunds: boolean;
}
const NONE: Cover = { stellar: false, refunds: false };

let asked: Promise<Cover> | null = null;
/** What Grantis is paying for right now. Nothing, until it knows. */
export function useGasCover(): Cover {
  const [cover, setCover] = useState(NONE);
  useEffect(() => {
    let live = true;
    asked ??= fetch(`${own || GRANTIS_API_URL}/v1/gasless`)
      .then((r) => (r.ok ? (r.json() as Promise<{ wallets?: { stellar?: string | null; evm?: string | null } }>) : null))
      .then((found) => ({ stellar: Boolean(found?.wallets?.stellar), refunds: Boolean(found?.wallets?.evm) }))
      .catch(() => NONE);
    void asked.then((found) => live && setCover(found));
    return () => {
      live = false;
    };
  }, []);
  return cover;
}
