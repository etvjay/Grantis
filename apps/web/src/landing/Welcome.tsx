import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { HELLO_PATH } from "./hello";
import { play, setSound } from "./sound";

const EASE = [0.65, 0, 0.2, 1] as const;

/**
 * Browsers stay silent until someone taps, so the greeting writes itself first and the tap that
 * lets you in is also what starts the sound. The page is already loaded behind the doors.
 */
export function Welcome({
  still,
  onOpen,
  onDone,
}: {
  still: boolean;
  onOpen: () => void;
  onDone: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const started = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);

  const enter = (withSound: boolean) => {
    if (started.current) return;
    started.current = true;
    setSound(withSound);
    // A new audio context needs a moment before it reports itself running.
    if (withSound) window.setTimeout(() => play("hello"), 60);
    setOpening(true);
    window.setTimeout(onOpen, still ? 0 : 520);
    window.setTimeout(onDone, still ? 260 : 1850);
  };

  const enterRef = useRef(enter);
  enterRef.current = enter;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (e.target instanceof HTMLButtonElement && (e.key === "Enter" || e.key === " ")) return;
      e.preventDefault();
      enterRef.current(true);
    };
    window.addEventListener("keydown", key);
    dialog.current?.focus({ preventScroll: true });
    document.documentElement.classList.add("lg-locked");
    return () => {
      window.removeEventListener("keydown", key);
      document.documentElement.classList.remove("lg-locked");
    };
  }, []);

  const door = { duration: 1.15, delay: 0.42, ease: EASE };

  return (
    <motion.div
      ref={dialog}
      tabIndex={-1}
      className="lg-welcome"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Grantis"
      data-opening={opening || undefined}
      animate={{ opacity: still && opening ? 0 : 1 }}
      transition={{ duration: 0.24 }}
      onClick={() => enter(true)}
    >
      <motion.div
        className="lg-door lg-door-l"
        animate={{ x: opening && !still ? "-101%" : 0 }}
        transition={door}
      />
      <motion.div
        className="lg-door lg-door-r"
        animate={{ x: opening && !still ? "101%" : 0 }}
        transition={door}
      />
      <motion.div
        className="lg-door-light"
        initial={{ scaleY: 0, opacity: 0 }}
        animate={
          opening && !still
            ? { scaleY: 1, opacity: [0, 1, 1, 0], scaleX: [1, 1.6, 10, 26] }
            : { scaleY: 0, opacity: 0 }
        }
        transition={{ duration: 1.45, times: [0, 0.24, 0.55, 1], ease: "easeInOut", scaleY: { duration: 0.42, ease: EASE } }}
      />

      <motion.div
        className="lg-hello"
        animate={
          opening && !still
            ? { opacity: 0, scale: 1.14, filter: "blur(14px)" }
            : { opacity: 1, scale: 1, filter: "blur(0px)" }
        }
        transition={{ duration: 0.5, ease: "easeIn" }}
      >
        <svg viewBox="0 0 460 236" className="lg-hello-word" role="img" aria-label="hello">
          <defs>
            <linearGradient id="lg-ink" x1="0" y1="0" x2="1" y2="0.25">
              <stop offset="0" stopColor="#c99763" />
              <stop offset="0.4" stopColor="#f0cfa0" />
              <stop offset="0.72" stopColor="#faf0df" />
              <stop offset="1" stopColor="#d9ae74" />
            </linearGradient>
          </defs>
          {[
            { stroke: "url(#lg-ink)", strokeWidth: 13, opacity: 1 },
            { stroke: "#fffaf0", strokeWidth: 2.4, opacity: 0.55 },
          ].map((pen, i) => (
            <path
              key={i}
              className="lg-pen"
              d={HELLO_PATH}
              pathLength={1}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke={pen.stroke}
              strokeWidth={pen.strokeWidth}
              strokeOpacity={pen.opacity}
              transform={i ? "translate(-1.6 -2.6)" : undefined}
            />
          ))}
        </svg>

        <motion.div
          className="lg-hello-actions"
          initial={{ opacity: 0, y: still ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: still ? 0 : 0.7 }}
        >
          <button
            type="button"
            className="lg-btn lg-btn-gold lg-btn-lg"
            onClick={(e) => {
              e.stopPropagation();
              enter(true);
            }}
          >
            Come in
          </button>
          <button
            type="button"
            className="lg-quiet-link"
            onClick={(e) => {
              e.stopPropagation();
              enter(false);
            }}
          >
            Enter without sound
          </button>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
