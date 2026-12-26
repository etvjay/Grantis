import { useRef, type ReactNode } from "react";
import { motion, useScroll, useTransform } from "motion/react";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * Word-by-word blur-to-sharp reveal observed across every chapter headline.
 * Splits only editorial display text (never live amounts or wallet addresses).
 */
export function BlurWords({
  lines,
  className = "",
  as: Tag = "h2",
  immediate = false,
  delay = 0,
  align = "center",
}: {
  lines: string[];
  className?: string;
  as?: "h1" | "h2" | "h3";
  immediate?: boolean;
  delay?: number;
  align?: "center" | "left";
}) {
  let wordIndex = 0;

  return (
    <Tag
      className={className}
      aria-label={lines.join(" ")}
      style={{ textAlign: align, width: "100%" }}
    >
      {lines.map((line, lineIdx) => (
        <span
          key={lineIdx}
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: align === "center" ? "center" : "flex-start",
            columnGap: "0.24em",
          }}
        >
          {line.split(" ").map((word, idx) => {
            const current = wordIndex++;
            const transition = {
              duration: 0.65,
              delay: delay + current * 0.058,
              ease: EASE_OUT,
            };
            const initial = { opacity: 0, filter: "blur(7px)", y: 8 };
            const target = { opacity: 1, filter: "blur(0px)", y: 0 };

            return (
              <motion.span
                key={`${lineIdx}-${idx}`}
                initial={initial}
                animate={immediate ? target : undefined}
                whileInView={immediate ? undefined : target}
                viewport={immediate ? undefined : { once: true, amount: 0.35 }}
                transition={transition}
                style={{
                  display: "inline-block",
                  willChange: "transform, filter, opacity",
                }}
              >
                {word}
              </motion.span>
            );
          })}
        </span>
      ))}
    </Tag>
  );
}

/**
 * Center-out expanding capsule for the floating top navigation bar.
 * Starts as a compact pill holding the brand/active route, then widens smoothly
 * to reveal the full set of tabs.
 */
export function ExpandingNavPill({
  children,
  animateOnMount = true,
}: {
  children: ReactNode;
  animateOnMount?: boolean;
}) {
  if (!animateOnMount) {
    return <div className="gr-nav-pills">{children}</div>;
  }

  return (
    <motion.div
      className="gr-nav-pills"
      initial={{ opacity: 0.35, scaleX: 0.24, maxWidth: 180 }}
      animate={{ opacity: 1, scaleX: 1, maxWidth: 680 }}
      transition={{ duration: 0.72, delay: 0.16, ease: EASE_OUT }}
      style={{ transformOrigin: "center", overflow: "hidden" }}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.42, delay: 0.46, ease: EASE_OUT }}
        style={{ display: "flex", alignItems: "center", gap: 2 }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * Subtle continuous scroll-velocity vertical shift for atmospheric depth layers.
 */
export function ParallaxPlane({
  children,
  offset = 32,
  className,
}: {
  children: ReactNode;
  offset?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y, willChange: "transform" }}>{children}</motion.div>
    </div>
  );
}

/**
 * Original Grantis orbital clearinghouse horizon: concentric meridian arcs
 * representing EVM domains (d0, d1, d6) converging into Stellar (d27),
 * framed with subtle radial glow and film grain (zero mountain silhouette copy).
 */
export function OrbitalHorizon() {
  return (
    <ParallaxPlane offset={20} className="gr-hero-horizon">
      <div className="gr-orbital-stage" aria-hidden="true">
        <div className="gr-orbital-glow gr-orbital-glow-teal" />
        <div className="gr-orbital-glow gr-orbital-glow-copper" />
        <svg
          viewBox="0 0 1440 520"
          preserveAspectRatio="xMidYMax slice"
          className="gr-orbital-svg"
        >
          <defs>
            <linearGradient id="gr-arc-a" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(76, 150, 168, 0)" />
              <stop offset="50%" stopColor="rgba(166, 220, 232, 0.34)" />
              <stop offset="100%" stopColor="rgba(224, 113, 58, 0)" />
            </linearGradient>
            <linearGradient id="gr-arc-b" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(224, 113, 58, 0)" />
              <stop offset="50%" stopColor="rgba(243, 161, 118, 0.28)" />
              <stop offset="100%" stopColor="rgba(76, 150, 168, 0)" />
            </linearGradient>
            <linearGradient id="gr-floor-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(9, 13, 16, 0)" />
              <stop offset="68%" stopColor="rgba(9, 13, 16, 0.72)" />
              <stop offset="100%" stopColor="#090d10" />
            </linearGradient>
          </defs>

          {/* Concentric settlement meridian arcs */}
          <ellipse cx="720" cy="610" rx="920" ry="390" fill="none" stroke="url(#gr-arc-a)" strokeWidth="1" />
          <ellipse cx="720" cy="625" rx="760" ry="315" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
          <ellipse cx="720" cy="640" rx="610" ry="245" fill="none" stroke="url(#gr-arc-b)" strokeWidth="1.2" />
          <ellipse cx="720" cy="655" rx="465" ry="180" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

          {/* Subtle converging route rails (d0, d1, d6 -> d27) */}
          <motion.path
            d="M 160 460 Q 480 280 720 340"
            fill="none"
            stroke="url(#gr-arc-a)"
            strokeWidth="1.1"
            strokeDasharray="4 6"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.7 }}
            transition={{ duration: 1.4, delay: 0.3, ease: EASE_OUT }}
          />
          <motion.path
            d="M 1280 460 Q 960 280 720 340"
            fill="none"
            stroke="url(#gr-arc-b)"
            strokeWidth="1.1"
            strokeDasharray="4 6"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.7 }}
            transition={{ duration: 1.4, delay: 0.45, ease: EASE_OUT }}
          />
          <motion.circle
            cx="720"
            cy="340"
            r="3"
            fill="#f4f5f6"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 0.85, scale: 1 }}
            transition={{ duration: 0.5, delay: 1.1, ease: EASE_OUT }}
          />
          <rect x="0" y="210" width="1440" height="310" fill="url(#gr-floor-fade)" />
        </svg>
        <div className="gr-orbital-grain" />
      </div>
    </ParallaxPlane>
  );
}

/**
 * Scroll-linked luminous horizontal beam that lights each lifecycle step as it crosses.
 */
export function ScrollBeam() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 85%", "center 45%"],
  });
  const scaleX = useTransform(scrollYProgress, [0, 1], [0.06, 1]);

  return (
    <div ref={ref} className="gr-beam-track" aria-hidden="true">
      <motion.div className="gr-beam-fill" style={{ scaleX }} />
    </div>
  );
}

/**
 * Center-out expanding pill reveal (supports both mount-immediate hero and scroll-triggered footer).
 */
export function PillBloom({
  children,
  delay = 0.25,
  immediate = false,
}: {
  children: ReactNode;
  delay?: number;
  immediate?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scaleX: 0.16, scaleY: 0.68 }}
      animate={immediate ? { opacity: 1, scaleX: 1, scaleY: 1 } : undefined}
      whileInView={immediate ? undefined : { opacity: 1, scaleX: 1, scaleY: 1 }}
      viewport={immediate ? undefined : { once: true, amount: 0.5 }}
      transition={{ duration: 0.58, delay, ease: EASE_OUT }}
      style={{ display: "inline-flex", transformOrigin: "center" }}
    >
      {children}
    </motion.div>
  );
}
