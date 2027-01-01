import { useEffect, useLayoutEffect, useRef } from "react";
import { BrandMark } from "../components/AppHeader";
import { LEAVE_AFTER, SPLIT_EARLIEST, SPLIT_TAKES, WORD_AFTER, dropPose } from "./dropMotion";
import { createDropPainter } from "./dropShader";
import { play, unlockSound } from "./sound";

const NAME = "Grantis";
/** Never hold the page back longer than this, however slow the connection is. */
const LONGEST_WAIT = 3.4;
const GLIDE = 860;

/** Resolves once the first screen can be shown properly: fonts in, hero photo decoded. */
async function firstScreenReady() {
  const hero = new Image();
  hero.src = "/scene-hero.webp";
  await Promise.allSettled([document.fonts?.ready, hero.decode()]);
}

/**
 * A gold drop rises, wobbles for as long as the page needs, and pinches into the logo with the
 * name beside it. The logo then glides to its place in the navbar while the page opens behind it.
 * Any click, key or scroll hurries it along.
 */
export function Loader({
  still,
  target,
  onLeave,
  onDone,
}: {
  still: boolean;
  /** The logo in the navbar, where this one lands. */
  target: () => HTMLElement | null;
  onLeave: () => void;
  onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lockup = useRef<HTMLDivElement>(null);
  const calls = useRef({ onLeave, onDone, target });
  calls.current = { onLeave, onDone, target };

  useLayoutEffect(() => {
    document.documentElement.classList.add("lg-locked");
    return () => document.documentElement.classList.remove("lg-locked");
  }, []);

  useEffect(() => {
    const el = root.current;
    const logo = lockup.current;
    const surface = canvas.current;
    if (!el || !logo || !surface) return;

    const mark = logo.querySelector("svg") as SVGElement;
    const letters = [...logo.querySelectorAll<HTMLElement>("[data-letter]")];
    const painter = still ? null : createDropPainter(surface);
    const timers: number[] = [];
    let frame = 0;
    let gone = false;

    if (navigator.userActivation?.hasBeenActive) unlockSound();

    const leave = () => {
      if (gone) return;
      gone = true;
      calls.current.onLeave();
      const seat = calls.current.target()?.getBoundingClientRect();
      const from = logo.getBoundingClientRect();
      el.dataset.leaving = "";
      if (!still && seat) {
        logo.animate(
          {
            transform: [
              "none",
              `translate(${seat.left - from.left}px, ${seat.top - from.top}px) scale(${seat.width / from.width})`,
            ],
          },
          { duration: GLIDE, easing: "cubic-bezier(0.7, 0, 0.16, 1)", fill: "forwards" },
        );
      }
      timers.push(window.setTimeout(() => calls.current.onDone(), still ? 260 : GLIDE));
    };

    if (!painter) {
      // No drop: show the finished logo for a moment, then open the page.
      el.dataset.formed = "";
      if (still) el.dataset.still = "";
      letters.forEach((l) => (l.style.opacity = "1"));
      timers.push(window.setTimeout(leave, still ? 520 : 1100));
      return () => {
        timers.forEach(clearTimeout);
      };
    }

    let clock = 0;
    let last = 0;
    let ready = false;
    let hurry = false;
    let splitAt: number | null = null;
    let landed = false;
    let named = false;
    void firstScreenReady().then(() => (ready = true));

    const box = mark.getBoundingClientRect();
    const unit = box.width / 64;
    const lockX = box.left + box.width / 2 - window.innerWidth / 2;

    const tick = (now: number) => {
      // Slow frames stretch time a little rather than skipping the shape change.
      const step = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      clock += step * (hurry ? 3.2 : 1);

      if (splitAt === null && clock >= SPLIT_EARLIEST && (ready || hurry || clock > LONGEST_WAIT)) {
        splitAt = clock;
        play("gather");
      }
      if (!landed && clock > 0.4) {
        landed = true;
        play("drop");
      }
      painter.draw(dropPose(clock, splitAt, window.innerHeight, unit, lockX), unit);

      const since = splitAt === null ? -1 : clock - splitAt;
      if (!named && since > WORD_AFTER) {
        named = true;
        letters.forEach((l, i) =>
          l.animate(
            {
              opacity: [0, 1],
              transform: ["translateX(-0.5em) scale(0.86)", "none"],
              filter: ["blur(0.22em)", "blur(0)"],
            },
            {
              duration: hurry ? 220 : 480,
              delay: i * (hurry ? 12 : 36),
              easing: "cubic-bezier(0.16, 1, 0.3, 1)",
              fill: "both",
            },
          ),
        );
      }
      // The drawn bars and the real logo line up exactly, so one can fade over the other.
      if (since > SPLIT_TAKES) el.dataset.formed = "";
      if (since > LEAVE_AFTER) leave();
      if (since < LEAVE_AFTER + 0.4) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (e.type === "pointerdown" || e.type === "keydown") unlockSound();
      hurry = true;
    };
    const events = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    events.forEach((name) => window.addEventListener(name, skip, { passive: true }));

    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      events.forEach((name) => window.removeEventListener(name, skip));
      painter.dispose();
    };
  }, [still]);

  return (
    <div ref={root} className="lg-loader" role="status" aria-label="Loading Grantis">
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={lockup} className="lg-lockup" aria-hidden="true">
        <BrandMark />
        <span>
          {[...NAME].map((letter, i) => (
            <span key={i} data-letter>
              {letter}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
