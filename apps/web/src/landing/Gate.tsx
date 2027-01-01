import { motion } from "motion/react";

export type Ending = "held" | "approved" | "declined" | "expired";

const SPRING = { type: "spring", stiffness: 120, damping: 15 } as const;
const SLIDE = { type: "spring", stiffness: 70, damping: 14 } as const;

const describe = (ending: Ending, amount: string) => DESCRIPTION[ending].replaceAll("10 USDC", `${amount} USDC`);

const DESCRIPTION: Record<Ending, string> = {
  held: "10 USDC waits in front of a closed gate, between the buyer and the studio.",
  approved: "The gate is open. 10 USDC has moved to the studio and a 30-day pass to the buyer.",
  declined: "The gate stayed closed. 10 USDC has gone back to the buyer.",
  expired: "24 hours passed with no answer. 10 USDC has gone back to the buyer.",
};

/**
 * The logo as a working gate: two pillars with light in the gap. The money and the pass can only
 * cross together, and the light only ever appears on approval.
 */
export function Gate({
  ending,
  amount = "10",
  className = "",
}: {
  ending: Ending;
  amount?: string;
  className?: string;
}) {
  const open = ending === "approved";
  const back = ending === "declined" || ending === "expired";
  const coinX = open ? 346 : back ? 54 : 200;

  return (
    <svg
      viewBox="0 0 400 172"
      className={`lg-gate ${className}`}
      role="img"
      aria-label={describe(ending, amount)}
    >
      <defs>
        <linearGradient id="lg-gap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#faf0df" />
          <stop offset="0.55" stopColor="#f0cfa0" />
          <stop offset="1" stopColor="#c99763" />
        </linearGradient>
        <linearGradient id="lg-pillar-l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2a2219" />
          <stop offset="1" stopColor="#77623f" />
        </linearGradient>
        <linearGradient id="lg-pillar-r" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8f774f" />
          <stop offset="1" stopColor="#30271b" />
        </linearGradient>
        <radialGradient id="lg-bloom">
          <stop offset="0" stopColor="#f6d9a6" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#d9a863" stopOpacity="0.28" />
          <stop offset="1" stopColor="#c99763" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lg-coin" cx="0.36" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#fff4dc" />
          <stop offset="0.45" stopColor="#e8c88f" />
          <stop offset="1" stopColor="#a97b3f" />
        </radialGradient>
        <linearGradient id="lg-floor" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c9a96e" stopOpacity="0" />
          <stop offset="0.5" stopColor="#c9a96e" stopOpacity="0.7" />
          <stop offset="1" stopColor="#c9a96e" stopOpacity="0" />
        </linearGradient>
      </defs>

      <motion.ellipse
        cx="200"
        cy="78"
        rx="150"
        ry="92"
        fill="url(#lg-bloom)"
        initial={false}
        animate={{ opacity: open ? 1 : 0, scale: open ? 1 : 0.3 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />
      <rect x="20" y="131" width="360" height="1.5" fill="url(#lg-floor)" />

      <motion.rect
        x="194"
        y="18"
        width="12"
        height="113"
        fill="url(#lg-gap)"
        initial={false}
        animate={{ opacity: open ? 1 : 0.07, scaleX: open ? 5.4 : 0.5 }}
        transition={SPRING}
      />
      <motion.g initial={false} animate={{ x: open ? -30 : 0 }} transition={SPRING}>
        <rect x="160" y="18" width="37" height="113" rx="4" fill="url(#lg-pillar-l)" />
        <rect x="160" y="18" width="37" height="1.5" rx="0.75" fill="#c9a96e" opacity="0.5" />
      </motion.g>
      <motion.g initial={false} animate={{ x: open ? 30 : 0 }} transition={SPRING}>
        <rect x="203" y="18" width="37" height="113" rx="4" fill="url(#lg-pillar-r)" />
        <rect x="203" y="18" width="37" height="1.5" rx="0.75" fill="#c9a96e" opacity="0.5" />
      </motion.g>

      {(
        [
          [54, "Buyer"],
          [346, "Studio"],
        ] as const
      ).map(([cx, label]) => (
        <g key={label}>
          <circle cx={cx} cy="96" r="29" fill="rgba(244,239,230,0.05)" stroke="#7d7466" />
          <text x={cx} y="156" textAnchor="middle" className="lg-gate-label">
            {label}
          </text>
        </g>
      ))}

      <motion.g
        initial={false}
        animate={{ x: open ? 54 : 200, opacity: open ? 1 : 0, scale: open ? 1 : 0.4 }}
        transition={{ ...SLIDE, delay: open ? 0.16 : 0 }}
      >
        <path
          d="M-31-19h62a5 5 0 0 1 5 5v9a5 5 0 0 0 0 10v9a5 5 0 0 1-5 5h-62a5 5 0 0 1-5-5v-9a5 5 0 0 0 0-10v-9a5 5 0 0 1 5-5Z"
          transform="translate(0 96)"
          fill="#e8d2ad"
        />
        <text y="100" textAnchor="middle" className="lg-gate-ink">
          30 days
        </text>
      </motion.g>

      <motion.g
        initial={false}
        animate={{ x: coinX, y: ending === "held" ? [0, -4, 0] : 0 }}
        transition={{
          x: { ...SLIDE, delay: open ? 0.16 : 0 },
          y: ending === "held" ? { duration: 3.2, repeat: Infinity, ease: "easeInOut" } : SPRING,
        }}
      >
        <circle cy="96" r="21" fill="url(#lg-coin)" />
        <circle cy="96" r="17" fill="none" stroke="#7a5524" strokeOpacity="0.45" />
        <text y="101" textAnchor="middle" className="lg-gate-ink lg-gate-ten">
          {amount}
        </text>
      </motion.g>
    </svg>
  );
}
