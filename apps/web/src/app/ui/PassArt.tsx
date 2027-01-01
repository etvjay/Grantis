import { useId } from "react";

/** Stone, lamplight and one open door. Every pass gets its own hall, drawn from its number. */
const HALLS = [
  { deep: "#1d160c", stone: "#6d5632", lamp: "#f3dcb0" }, // gold
  { deep: "#1f110c", stone: "#7d4631", lamp: "#ffc9a6" }, // clay
  { deep: "#0f1712", stone: "#4a6650", lamp: "#d6efcf" }, // sage
  { deep: "#0e141c", stone: "#47617f", lamp: "#cfe3fb" }, // slate
  { deep: "#180f1a", stone: "#6b4f74", lamp: "#f0d3f3" }, // plum
  { deep: "#181713", stone: "#75705f", lamp: "#f6f0dc" }, // sand
] as const;

function numbers(seed: number) {
  // Stir the seed first: passes made one after another have numbers that are close together.
  let s = (Math.abs(Math.imul(seed ^ (seed >>> 15), 2_246_822_519)) % 2_147_483_646) + 1;
  return () => (s = (s * 48_271) % 2_147_483_647) / 2_147_483_647;
}

const hallOf = (id: number) => HALLS[Math.floor(numbers(id + 7)() * HALLS.length)];

export function PassArt({ id, className = "" }: { id: number; className?: string }) {
  const ref = useId();
  const roll = numbers(id);
  const hall = hallOf(id);
  roll();
  const bars = 6 + Math.floor(roll() * 4);
  const open = 1 + Math.floor(roll() * (bars - 2));
  const widths = Array.from({ length: bars }, (_, i) => (i === open ? 0.5 : 0.7 + roll() * 0.9));
  const scale = 320 / widths.reduce((a, b) => a + b, 0);
  let x = 0;
  const slabs = widths.map((w, i) => {
    const slab = { x, w: w * scale, top: 8 + roll() * 46, shade: 0.5 + roll() * 0.5, open: i === open };
    x += slab.w;
    return slab;
  });
  const door = slabs[open];
  const centre = door.x + door.w / 2;
  return (
    <svg className={`ws-art ${className}`} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${ref}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hall.stone} />
          <stop offset="1" stopColor={hall.deep} />
        </linearGradient>
        <linearGradient id={`${ref}-door`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hall.lamp} stopOpacity="0.82" />
          <stop offset="1" stopColor={hall.lamp} />
        </linearGradient>
        <radialGradient id={`${ref}-glow`} cx={centre} cy="140" r="150" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={hall.lamp} stopOpacity="0.5" />
          <stop offset="1" stopColor={hall.lamp} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${ref}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hall.lamp} stopOpacity="0.55" />
          <stop offset="1" stopColor={hall.lamp} stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={hall.deep} />
      {slabs.map((s, i) => (
        <rect
          key={i}
          x={s.x}
          y={s.open ? 30 : s.top}
          width={s.w - 1.5}
          height={140 - (s.open ? 30 : s.top)}
          fill={`url(#${ref}-${s.open ? "door" : "wall"})`}
          opacity={s.open ? 1 : s.shade}
        />
      ))}
      <rect width="320" height="140" fill={`url(#${ref}-glow)`} />
      <polygon
        points={`${door.x},140 ${door.x + door.w - 1.5},140 ${centre + door.w * 1.9},180 ${centre - door.w * 1.3},180`}
        fill={`url(#${ref}-floor)`}
      />
    </svg>
  );
}
