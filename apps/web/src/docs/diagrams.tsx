import type { ReactNode } from "react";

function Box({ x, y, w, title, note, tone }: { x: number; y: number; w: number; title: string; note?: string; tone?: "gold" | "quiet" }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={note ? 58 : 42} rx={10} className={`gd-node${tone ? ` ${tone}` : ""}`} />
      <text x={x + w / 2} y={y + (note ? 25 : 26)} textAnchor="middle" className="gd-node-title">
        {title}
      </text>
      {note && (
        <text x={x + w / 2} y={y + 43} textAnchor="middle" className="gd-node-note">
          {note}
        </text>
      )}
    </g>
  );
}

function Arrow({ d, label, at }: { d: string; label?: string; at?: [number, number] }) {
  return (
    <g>
      <path d={d} className="gd-arrow" markerEnd="url(#gd-tip)" />
      {label && at && (
        <text x={at[0]} y={at[1]} textAnchor="middle" className="gd-arrow-label">
          {label}
        </text>
      )}
    </g>
  );
}

function Drawing({ height, children }: { height: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 760 ${height}`} aria-hidden="true">
      <defs>
        <marker id="gd-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="#c9a96e" />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

/** Each drawing repeats what its text version says, so nothing here is only in the picture. */
export const DIAGRAMS: Readonly<Record<string, ReactNode>> = {
  order: (
    <Drawing height={250}>
      <Box x={16} y={96} w={150} title="Buyer pays" note="10 USDC" />
      <Box x={236} y={96} w={164} title="Held in escrow" note="no pass yet" tone="gold" />
      <Box x={562} y={14} w={184} title="Approved" note="studio paid + pass starts" tone="gold" />
      <Box x={562} y={96} w={184} title="Declined" note="full refund, no pass" />
      <Box x={562} y={178} w={184} title="Expired" note="full refund, no pass" />
      <Arrow d="M166 125H228" />
      <Arrow d="M400 114C470 100 480 43 554 43" label="studio says yes" at={[474, 76]} />
      <Arrow d="M400 125H554" label="studio says no" at={[476, 129]} />
      <Arrow d="M400 136C470 150 480 207 554 207" label="24 hours pass" at={[474, 184]} />
    </Drawing>
  ),
  crosschain: (
    <Drawing height={300}>
      <text x={16} y={24} className="gd-lane">Buyer’s chain</text>
      <text x={290} y={24} className="gd-lane">Circle</text>
      <text x={540} y={24} className="gd-lane">Stellar</text>
      <line x1={250} y1={12} x2={250} y2={290} className="gd-lane-line" />
      <line x1={500} y1={12} x2={500} y2={290} className="gd-lane-line" />
      <Box x={16} y={44} w={204} title="USDC is burned" note="names escrow and studio" />
      <Box x={280} y={44} w={190} title="Signs the burn" note="seconds to minutes" />
      <Box x={540} y={44} w={204} title="Minted into escrow" note="held for the studio" tone="gold" />
      <Box x={540} y={132} w={204} title="Approved" note="studio paid + pass starts" tone="gold" />
      <Box x={540} y={222} w={204} title="Declined or expired" note="USDC is burned" />
      <Box x={280} y={222} w={190} title="Signs the refund" note="usually seconds" />
      <Box x={16} y={222} w={204} title="Back with the buyer" note="same wallet, same chain" />
      <Arrow d="M220 73H272" />
      <Arrow d="M470 73H532" />
      <Arrow d="M642 102V124" />
      <Arrow d="M540 86C516 100 514 236 532 246" />
      <Arrow d="M540 251H478" />
      <Arrow d="M280 251H228" />
    </Drawing>
  ),
};
