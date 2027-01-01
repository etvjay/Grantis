import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BuyerBook, StudioBook, StudioClient } from "@grantis-stellar/sdk/studio";
import { play, type SoundName } from "../../landing/sound";
import type { Wallets } from "../useWallets";
import { prepareWallet, problemText, reader, signedBy } from "./client";
import { CHANGED, SAMPLE_BUYER, SAMPLE_STUDIO, sampleClient } from "./sample";
import { nowSeconds } from "./text";

/** Something read from Stellar and kept fresh while it's on screen. */
export interface Live<T> {
  data: T | null;
  phase: "idle" | "loading" | "ready" | "failed";
  /** The last look didn't work, so this may be out of date. */
  stale: boolean;
  readAt: number | null;
  refresh: () => Promise<void>;
}

const REFRESH_MS = 20_000;

function useLive<T>(key: string | null, load: () => Promise<T>): Live<T> {
  const [state, setState] = useState<Omit<Live<T>, "refresh">>({ data: null, phase: "idle", stale: false, readAt: null });
  const job = useRef(load);
  job.current = load;
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    if (!key) return;
    const mine = ++turn.current;
    try {
      const data = await job.current();
      if (mine === turn.current) setState({ data, phase: "ready", stale: false, readAt: nowSeconds() });
    } catch {
      // Keep what we last saw and say it may be old. Never show an outage as "nothing here".
      if (mine === turn.current) setState((s) => (s.data ? { ...s, stale: true } : { ...s, phase: "failed" }));
    }
  }, [key]);

  useEffect(() => {
    setState({ data: null, phase: key ? "loading" : "idle", stale: false, readAt: null });
    if (!key) return;
    void refresh();
    const soon = () => void refresh();
    const timer = window.setInterval(() => document.visibilityState === "visible" && soon(), REFRESH_MS);
    window.addEventListener(CHANGED, soon);
    return () => {
      turn.current++; // Whatever is still on its way belongs to another wallet now.
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, soon);
    };
  }, [key, refresh]);

  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}

export interface Desk {
  sample: boolean;
  wallets: Wallets;
  /** The Stellar wallet in use. */
  me: string | null;
  evm: string | null;
  /** This wallet signs without asking, because its key is in the page or with the email sign-in. */
  quiet: boolean;
  /** Reading needs no wallet. */
  read: StudioClient;
  /** The visitor's own studio. */
  studio: Live<StudioBook>;
  /** The studio on screen: their own, or one they work for. */
  book: Live<StudioBook>;
  /** Whose studio is on screen. */
  at: string | null;
  owner: boolean;
  mine: Live<BuyerBook>;
  /** Every wallet that is theirs. */
  wallet: string[];
  go: (to: string) => void;
  /** Address of a page, in the sample or for real. */
  to: (path: string) => string;
  now: number;
  /** What's being sent right now, by the key it was started with. */
  busy: string | null;
  problem: { key: string; text: string } | null;
  clearProblem: () => void;
  /** Sends something. Resolves to null if it didn't work, with the reason in `problem`. */
  act: <T>(key: string, job: (client: StudioClient) => Promise<T>, options?: { sound?: SoundName; as?: string }) => Promise<T | null>;
}

const DeskContext = createContext<Desk | null>(null);
export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error("useDesk needs a DeskProvider above it.");
  return desk;
}

export function DeskProvider({
  wallets,
  sample,
  at,
  onNavigate,
  children,
}: {
  wallets: Wallets;
  sample: "studio" | "me" | null;
  /** Another studio this person works for. */
  at: string | null;
  onNavigate: (to: string) => void;
  children: ReactNode;
}) {
  const me = sample === "studio" ? SAMPLE_STUDIO : sample === "me" ? SAMPLE_BUYER : (wallets.stellar?.address ?? null);
  const evm = sample ? null : wallets.evm;
  const read = useMemo(() => (sample ? sampleClient(me as string) : reader), [sample, me]);
  const kind = wallets.stellar?.kind;
  const quiet = Boolean(sample) || kind === "test" || kind === "email";

  const studioOf = sample ? SAMPLE_STUDIO : me;
  const studio = useLive(studioOf, () => read.loadStudio(studioOf as string));
  const away = useLive(at && at !== studioOf ? at : null, () => read.loadStudio(at as string));
  const mine = useLive(me || evm ? `${me}|${evm}` : null, () => read.loadBuyer(me, evm ? [evm] : []));

  const [now, setNow] = useState(nowSeconds);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowSeconds()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ key: string; text: string } | null>(null);
  const wrongNetwork = !sample && wallets.stellar !== null && !wallets.stellar.isTestnet;

  const act = useCallback<Desk["act"]>(
    async (key, job, { sound, as } = {}) => {
      const signer = as ?? me;
      setProblem(null);
      if (!signer) {
        setProblem({ key, text: "Connect a Stellar wallet first." });
        return null;
      }
      if (wrongNetwork) {
        setProblem({ key, text: "Your Stellar wallet isn’t on Testnet. Switch it, then try again." });
        return null;
      }
      setBusy(key);
      try {
        if (!sample) await prepareWallet(signer);
        const result = await job(sample ? sampleClient(signer) : signedBy(signer));
        if (sound) play(sound);
        window.dispatchEvent(new Event(CHANGED));
        return result;
      } catch (error) {
        setProblem({ key, text: problemText(error) });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [me, sample, wrongNetwork],
  );

  const person = mine.data?.person;
  const own = useMemo(
    () => [...new Set([me, evm?.toLowerCase(), person?.address, ...(person?.wallets.map((w) => w.address) ?? [])])].filter(
      (w): w is string => Boolean(w),
    ),
    [me, evm, person],
  );

  const atHome = !at || at === studioOf;
  const value = useMemo<Desk>(
    () => ({
      sample: Boolean(sample),
      wallets,
      me,
      evm,
      quiet,
      read,
      studio,
      book: atHome ? studio : away,
      at: atHome ? studioOf : at,
      owner: atHome,
      mine,
      wallet: own,
      go: onNavigate,
      to: (path) => (sample ? path.replace(/^\/app/, "/app/sample") : path),
      now,
      busy,
      problem,
      clearProblem: () => setProblem(null),
      act,
    }),
    [sample, wallets, me, evm, quiet, read, studio, away, atHome, studioOf, at, mine, own, onNavigate, now, busy, problem, act],
  );
  return <DeskContext.Provider value={value}>{children}</DeskContext.Provider>;
}
