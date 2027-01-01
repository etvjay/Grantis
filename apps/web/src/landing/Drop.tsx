import { useRef, type HTMLAttributes, type PointerEvent, type FocusEvent } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";

const SPRING = { stiffness: 420, damping: 32, mass: 0.7 };

/**
 * One drop of liquid glass that flows between the `[data-drop]` children as you hover or tab
 * through them, instead of every row lighting up on its own.
 */
export function DropGroup({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  const target = {
    x: useMotionValue(0),
    y: useMotionValue(0),
    w: useMotionValue(0),
    h: useMotionValue(0),
    o: useMotionValue(0),
  };
  const x = useSpring(target.x, SPRING);
  const y = useSpring(target.y, SPRING);
  const width = useSpring(target.w, SPRING);
  const height = useSpring(target.h, SPRING);
  const opacity = useSpring(target.o, { stiffness: 260, damping: 30 });

  const flowTo = (node: EventTarget) => {
    const root = ref.current;
    const item = (node as Element).closest?.("[data-drop]");
    if (!root || !item || !root.contains(item)) return;
    const a = root.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    const next = { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
    (["x", "y", "w", "h"] as const).forEach((key) => {
      // Appear in place the first time; flow from the last spot after that.
      if (!shown.current) target[key].jump(next[key]);
      else target[key].set(next[key]);
    });
    if (!shown.current) {
      x.jump(next.x);
      y.jump(next.y);
      width.jump(next.w);
      height.jump(next.h);
    }
    shown.current = true;
    target.o.set(1);
  };

  const leave = () => {
    shown.current = false;
    target.o.set(0);
  };

  return (
    <div
      {...rest}
      ref={ref}
      className={`lg-drops ${className}`}
      onPointerOver={(e: PointerEvent) => e.pointerType === "mouse" && flowTo(e.target)}
      onPointerLeave={leave}
      onFocus={(e: FocusEvent) => (e.target as Element).matches(":focus-visible") && flowTo(e.target)}
      onBlur={leave}
    >
      <motion.span aria-hidden="true" className="lg-drop" style={{ x, y, width, height, opacity }} />
      {children}
    </div>
  );
}
