import { useEffect, useSyncExternalStore, type RefObject } from "react";
import { isSoundOn, onSoundChange, play, playHover, unlockSound } from "./sound";

const INTERACTIVE = "a[href], button:not(:disabled)";
const HOVERABLE = `${INTERACTIVE}, [data-drop]`;

export function useSoundOn(): boolean {
  return useSyncExternalStore(onSoundChange, isSoundOn, () => true);
}

const across = (el: Element) => {
  const r = el.getBoundingClientRect();
  return Math.min(1, Math.max(0, (r.left + r.width / 2) / window.innerWidth));
};

/**
 * One set of listeners gives every link and button on the page its hover note, press, release,
 * jelly wobble and ripple, so nothing can be added later and forgotten.
 * Mark a control `data-quiet` when its own click handler plays a sound.
 */
export function useFeel(ref: RefObject<HTMLElement | null>, still: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let hovered: Element | null = null;

    const find = (t: EventTarget | null, what = INTERACTIVE) =>
      (t as Element | null)?.closest?.(what) ?? null;

    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = find(e.target, HOVERABLE);
      if (el && el !== hovered) playHover(across(el));
      hovered = el;
    };

    const focus = (e: FocusEvent) => {
      const el = find(e.target);
      if (el?.matches(":focus-visible")) playHover(across(el));
    };

    const down = (e: PointerEvent) => {
      unlockSound();
      const el = find(e.target) as HTMLElement | null;
      if (!el) return;
      play("press", across(el) - 0.5);
      if (still) return;
      if (el.matches(".lg-btn, .lg-icon, .lg-seg button")) {
        const box = el.getBoundingClientRect();
        const ripple = document.createElement("span");
        ripple.className = "lg-ripple";
        ripple.style.left = `${e.clientX - box.left}px`;
        ripple.style.top = `${e.clientY - box.top}px`;
        el.appendChild(ripple);
        ripple.addEventListener("animationend", () => ripple.remove());
      }
    };

    const click = (e: MouseEvent) => {
      unlockSound();
      const el = find(e.target) as HTMLElement | null;
      if (!el) return;
      if (!el.hasAttribute("data-quiet")) play("release", across(el) - 0.5);
      if (e.detail > 0) navigator.vibrate?.(8);
      if (!still && el.matches(".lg-btn, .lg-icon")) {
        el.animate(
          { scale: ["0.94 1.05", "1.06 0.95", "0.98 1.02", "1 1"] },
          { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    };

    // Rim light: every sheet of glass turns its bright edge toward the pointer.
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (frame || still) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty("--lx", `${e.clientX}px`);
        root.style.setProperty("--ly", `${e.clientY}px`);
        root.querySelectorAll<HTMLElement>("[data-rim]").forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.bottom < 0 || r.top > window.innerHeight) return;
          const angle = Math.atan2(
            e.clientY - (r.top + r.height / 2),
            e.clientX - (r.left + r.width / 2),
          );
          el.style.setProperty("--rim", `${(angle * 180) / Math.PI + 90}deg`);
          el.style.setProperty("--mx", `${e.clientX - r.left}px`);
          el.style.setProperty("--my", `${e.clientY - r.top}px`);
        });
      });
    };

    root.addEventListener("pointerover", over);
    root.addEventListener("focusin", focus);
    root.addEventListener("pointerdown", down);
    root.addEventListener("click", click);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("pointerover", over);
      root.removeEventListener("focusin", focus);
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("click", click);
      window.removeEventListener("pointermove", move);
    };
  }, [ref, still]);
}
