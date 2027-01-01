import { useCallback, useEffect, useRef, useState } from "react";
import { CameraIcon, CheckCircleIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";
import { makeEntryCode, readEntryCode, type EntryCode, type StudioBook, type StudioOrder } from "@grantis-stellar/sdk/studio";
import { play } from "../../landing/sound";
import { useDesk } from "../desk/Desk";
import { sampleDoorOrders, sampleEntrySecret } from "../desk/sample";
import { ago, count, nowSeconds, shortWallet } from "../desk/text";
import { ActButton, Card, Freshness, Head, Note, Problem, Toggle, Who } from "../ui/bits";
import { PassArt } from "../ui/PassArt";
import { judge, type Verdict } from "./doorRules";
import { useCamera } from "./useCamera";

interface Scan {
  code: EntryCode;
  order: StudioOrder | null;
  name: string | null;
  verdict: Verdict;
}
type Result =
  | { step: "looking" }
  | { step: "unreadable" | "unreachable" }
  | ({ step: "found" | "in" } & Scan);

const MARK = { yes: CheckCircleIcon, ask: WarningIcon, no: XCircleIcon } as const;

export function StudioDoor({ book }: { book: StudioBook }) {
  const desk = useDesk();
  const { read, act, at, now, sample, quiet, owner } = desk;
  const [on, setOn] = useState(false);
  const [express, setExpress] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [typed, setTyped] = useState("");
  const last = useRef("");

  const letIn = useCallback(
    async (scan: Scan) => {
      const done = await act("door", (c) => c.checkIn(scan.code), { sound: "approve" });
      if (done) setResult({ ...scan, step: "in", order: scan.order && { ...scan.order, visited: done.visited, lastVisit: nowSeconds() } });
    },
    [act],
  );

  const look = useCallback(
    async (text: string) => {
      if (!text || text === last.current) return;
      last.current = text;
      const code = readEntryCode(text);
      if (!code) return setResult({ step: "unreadable" });
      setResult({ step: "looking" });
      try {
        const order = await read.getOrder(code.orderId);
        const person = order && (await read.getPerson(order.holder.address));
        const other = order && order.studio !== at ? ((await read.getStudio(order.studio))?.title ?? null) : null;
        const verdict = judge({ order, person, code, studio: at as string, otherStudio: other, contractId: read.contractId, now: nowSeconds() });
        const scan: Scan = { code, order, name: person?.handle || null, verdict };
        setResult({ step: "found", ...scan });
        if (verdict.kind !== "yes") play("decline");
        else if (express) await letIn(scan);
        else play("receipt");
      } catch {
        last.current = "";
        setResult({ step: "unreachable" });
      }
    },
    [read, at, express, letIn],
  );

  // The picture is only on the page while there's no answer, and a camera with nowhere to show it never opens.
  const camera = useCamera(on && !result, (text) => void look(text));
  // With a queue, go back to the camera by itself. The code just used is remembered, so it isn't read twice.
  const queueMoves = express && result?.step === "in";
  useEffect(() => {
    if (!queueMoves) return;
    const timer = window.setTimeout(() => setResult(null), 2_500);
    return () => window.clearTimeout(timer);
  }, [queueMoves]);
  const next = () => {
    last.current = "";
    setResult(null);
    setTyped("");
    desk.clearProblem();
  };

  const today = book.orders.filter((o) => o.lastVisit && now - o.lastVisit < 86_400).sort((a, b) => b.lastVisit - a.lastVisit);
  const inside = result && "order" in result ? result : null;
  const verdict = inside?.verdict;
  const shown = inside?.step === "in" ? "yes" : verdict?.kind;
  const Mark = MARK[shown ?? "no"];

  return (
    <>
      <Head title="Door" note={`Scan the code on someone’s phone to see if they can come in${book.studio ? ` at ${book.studio.title}` : ""}.`} />
      <div className="ws-cols">
        <section className="ws-card ws-door" data-verdict={result ? (shown ?? "no") : undefined} aria-live="assertive">
          {!result || result.step === "looking" ? (
            <div className="ws-view">
              <video ref={camera.video} muted playsInline data-on={camera.state === "on" || undefined} />
              {camera.state === "on" ? (
                <>
                  <i aria-hidden="true" />
                  <p>{result ? "Checking…" : "Hold their code in the frame"}</p>
                </>
              ) : (
                <div>
                  <p>
                    {camera.state === "blocked"
                      ? "The camera is blocked. Allow it in your browser’s settings for this site, then try again."
                      : camera.state === "missing"
                        ? "We can’t find a camera here. Open this page on a phone, or paste a code below."
                        : result
                          ? "Checking…"
                          : "Use this phone or computer’s camera. Nothing is recorded."}
                  </p>
                  <button type="button" className="lg-btn lg-btn-gold lg-btn-lg ap-with-icon" disabled={camera.state === "starting"} onClick={() => (setOn(false), window.setTimeout(() => setOn(true), 30))}>
                    <CameraIcon size={19} aria-hidden="true" />
                    {camera.state === "starting" ? "Opening the camera…" : "Open the camera"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="ws-verdict">
              <Mark size={64} weight="fill" aria-hidden="true" />
              <h2>
                {inside?.step === "in"
                  ? `${inside.name ? `@${inside.name}` : "They"}${inside.name ? " is" : "’re"} in`
                  : (verdict?.title ?? (result.step === "unreachable" ? "Can’t check right now" : "Not a Grantis code"))}
              </h2>
              <p>
                {inside?.step === "in"
                  ? inside.order?.terms?.visits
                    ? `${count(inside.order.terms.visits - inside.order.visited, "visit")} left on this pass.`
                    : `Visit number ${inside.order?.visited}.`
                  : (verdict?.why ??
                    (result.step === "unreachable"
                      ? "Stellar didn’t answer, so we won’t guess. Wait a moment and scan again."
                      : "Ask them to open their pass in Grantis and show the code there."))}
              </p>
              {inside?.order && (
                <div className="ws-verdict-pass">
                  <span>
                    <PassArt id={inside.order.passId} />
                  </span>
                  <div>
                    <strong>{inside.order.terms?.title}</strong>
                    <small>{inside.name ? `@${inside.name}` : shortWallet(inside.order.holder.address)}</small>
                  </div>
                </div>
              )}
              <div className="ws-acts">
                {inside?.step === "found" && verdict?.kind !== "no" && (
                  <ActButton id="door" kind="gold" doing="Letting them in…" onClick={() => void letIn(inside)}>
                    {verdict?.kind === "ask" ? "Let them in again" : "Let them in"}
                  </ActButton>
                )}
                <button type="button" className="lg-btn" data-quiet onClick={next}>
                  {inside?.step === "in" ? "Scan the next one" : "Scan again"}
                </button>
              </div>
              <Problem for="door" />
            </div>
          )}
        </section>

        <div className="ws-stack">
          {sample ? (
            <Card title="Try these">
              <p className="ws-dim ws-above">In the sample there’s nobody to scan, so here are four people at the door.</p>
              <div className="ws-pass-foot">
                {(
                  [
                    ["Maya’s pass", "maya", 0],
                    ["A screenshot", "maya", 600],
                    ["A used-up pass", "ended", 0],
                    ["Someone still waiting", "waiting", 0],
                  ] as const
                ).map(([label, who, old]) => (
                  <button
                    key={label}
                    type="button"
                    className="lg-btn lg-btn-sm"
                    onClick={() => {
                      const order = sampleDoorOrders()[who];
                      next();
                      if (order) void look(makeEntryCode(sampleEntrySecret(), read.contractId, order.id, nowSeconds() - old));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Card>
          ) : (
            <Card title="No camera?">
              <form
                className="ws-line"
                onSubmit={(e) => {
                  e.preventDefault();
                  next();
                  void look(typed);
                }}
              >
                <input className="ws-input" aria-label="Paste an entry code" placeholder="Paste an entry code" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
                <button type="submit" className="lg-btn" disabled={!typed.trim()}>
                  Check
                </button>
              </form>
            </Card>
          )}
          <Card>
            <Toggle checked={express} onChange={setExpress} label="Let people in straight away" hint="Good codes check in by themselves. Otherwise you press a button for each person." />
          </Card>
          <Card title="Came in today" aside={<span className="ws-dim">{today.length}</span>}>
            {today.length ? (
              <ul className="ws-rows">
                {today.slice(0, 8).map((o) => (
                  <li key={o.id}>
                    <Who name={book.names[o.holder.address]} wallet={o.holder.address} />
                    <span className="ws-grow" />
                    <span className="ws-dim">{ago(o.lastVisit, now)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ws-dim">Nobody yet.</p>
            )}
          </Card>
          {!quiet && <Note>Your wallet will ask you to confirm each person. To skip that, {owner ? "add someone to your team who signs in with email or a test wallet, and let them run the door" : "sign in here with email or a test wallet"}.</Note>}
        </div>
      </div>
      <Freshness live={desk.book} />
    </>
  );
}
