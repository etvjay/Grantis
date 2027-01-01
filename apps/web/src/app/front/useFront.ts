import { useCallback, useEffect, useState } from "react";
import type { Studio, StudioPass } from "@grantis-stellar/sdk/studio";
import { reader } from "../desk/client";
import { CHANGED } from "../desk/sample";

export type Front =
  | { phase: "loading" | "failed" | "nobody" }
  /** The name is taken, but its owner hasn't opened a studio. */
  | { phase: "closed"; owner: string }
  | { phase: "open"; studio: Studio; passes: StudioPass[]; names: Record<string, string> };

/** A studio's page, straight from Stellar, kept fresh so nobody pays for a place that's gone. */
export function useFront(handle: string): Front & { refresh: () => void } {
  const [front, setFront] = useState<Front>({ phase: "loading" });
  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((n) => n + 1), []);

  useEffect(() => {
    setFront({ phase: "loading" });
  }, [handle]);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const found = await reader.findStudio(handle);
      if (!found) return { phase: "nobody" } as const;
      if (!found.studio) return { phase: "closed", owner: found.owner } as const;
      const passes = await reader.getPasses(found.studio.address);
      const team = [...new Set(passes.filter((p) => p.onSale).flatMap((p) => p.terms.shares.map((s) => s.to)))];
      const members = await Promise.all(team.map((wallet) => reader.getMember(found.owner, wallet)));
      const names = Object.fromEntries(members.flatMap((m) => (m?.active ? [[m.address, m.name]] : [])));
      return { phase: "open", studio: found.studio, passes, names } as const;
    };
    const look = () =>
      load().then(
        (next) => live && setFront(next),
        () => live && setFront((now) => (now.phase === "open" ? now : { phase: "failed" })),
      );
    void look();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void look(), 30_000);
    const soon = () => void look();
    window.addEventListener(CHANGED, soon);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, soon);
    };
  }, [handle, turn]);

  return { ...front, refresh };
}
