/** Timing and shape of the loading drop, in seconds and logo units. No drawing in here. */

export interface DropPose {
  /** Centre of the drop, relative to the middle of the screen, in pixels. */
  x: number;
  y: number;
  /** Radius in logo units. */
  radius: number;
  /** How strongly the drop is bent into an oval, a triangle and a square. */
  modes: [number, number, number];
  /** 0 is one drop, 1 is the three bars of the logo. */
  split: number;
  /** How far apart liquid still sticks together, in logo units. */
  stick: number;
  /** Surface of the pool the drop rises from, in pixels below the middle of the screen. */
  pool: number;
  /** Light in the gap between the two pillars. */
  light: number;
}

/** The logo takes shape no earlier than this, and waits longer if the page is still loading. */
export const SPLIT_EARLIEST = 1.3;
export const SPLIT_TAKES = 0.72;
export const WORD_AFTER = 0.36;
export const LEAVE_AFTER = 1.1;

const LANDS = 0.56;
/** Far bigger than the logo, so the drop is the star before it gathers itself in. */
const RADIUS = 60;
const GATHERED = 22;
const TAU = Math.PI * 2;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => {
  const t = clamp(n);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
};

/** Under-damped spring from 1 to 0, so the drop overshoots a little and settles. */
function spring(t: number): number {
  const speed = 6.2;
  const damping = 0.58;
  const ring = speed * Math.sqrt(1 - damping ** 2);
  return Math.exp(-damping * speed * t) * (Math.cos(ring * t) + ((damping * speed) / ring) * Math.sin(ring * t));
}

/**
 * `splitAt` is when the drop starts turning into the logo, or null while the page is loading.
 * `lockX` is where the mark ends up once the name sits beside it.
 */
export function dropPose(t: number, splitAt: number | null, height: number, unit: number, lockX: number): DropPose {
  const from = height / 2 + RADIUS * unit * 0.55;
  const climb = spring(t);
  const speed = (spring(Math.max(0, t - 0.02)) - climb) / 0.02;

  // A real droplet rings at fixed ratios: the oval slowest, then the triangle, then the square.
  const since = Math.max(0, t - LANDS);
  const rung = (size: number, fade: number, beat: number) =>
    size * Math.exp(-fade * since) * Math.sin(TAU * beat * since);
  const waiting = clamp((t - 1.4) / 0.6) * 0.055;

  const progress = splitAt === null ? 0 : clamp((t - splitAt) / SPLIT_TAKES);
  const calm = 1 - ease(progress * 1.5);
  const gather = ease(progress * 1.5);
  const oval = clamp(speed / 4.5) * 0.3 - rung(0.23, 1.6, 1.7) + waiting * Math.sin(TAU * 0.8 * t);

  return {
    x: lockX * ease(progress),
    y: from * climb,
    radius: RADIUS * (0.56 + 0.44 * ease(t / 0.6)) * (1 - gather) + GATHERED * gather,
    modes: [
      oval * calm,
      (rung(0.075, 1.9, 3.3) + waiting * 0.5 * Math.sin(TAU * 1.3 * t)) * calm,
      rung(0.04, 2.4, 5.1) * calm,
    ],
    split: ease((progress - 0.12) / 0.8),
    stick: 15 * (1 - ease((progress - 0.25) / 0.75)),
    pool: height / 2 - 6 * unit + ease((t - 0.16) / 0.55) * 60 * unit,
    light: ease((progress - 0.55) / 0.45),
  };
}
