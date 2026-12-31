/** Geometry for the genie effect: a window pours into (or out of) a dock icon below it. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A horizontal cut across the window, in viewport pixels. */
export interface Cut {
  y: number;
  left: number;
  right: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Where the cut at height `v` of the window (0 = top edge, 1 = bottom edge) sits at progress `t`
 * (0 = open window, 1 = fully inside the icon). The sides pinch first, the bottom edge reaches
 * the icon next, and the top edge follows it down.
 */
export function genieCut(t: number, win: Box, icon: Box, v: number): Cut {
  const pinch = smooth(clamp(t / 0.55));
  const top = lerp(win.y, icon.y, smooth(clamp((t - 0.2) / 0.8)));
  const bottom = lerp(win.y + win.h, icon.y + icon.h, clamp(t / 0.7) ** 2);
  const y = lerp(top, bottom, v);
  const pull = smooth(clamp((y - win.y) / Math.max(1, icon.y - win.y))) * pinch;
  return {
    y,
    left: lerp(win.x, icon.x, pull),
    right: lerp(win.x + win.w, icon.x + icon.w, pull),
  };
}

/**
 * Perspective matrix (column order, as CSS `matrix3d` takes it) that maps a w by h strip at the
 * origin exactly onto the shape between two cuts, so neighbouring strips meet along one line.
 */
export function stripMatrix(top: Cut, bottom: Cut, w: number, h: number): number[] {
  const topWidth = Math.max(0.5, top.right - top.left);
  const bottomWidth = Math.max(0.5, bottom.right - bottom.left);
  const depth = topWidth / bottomWidth;
  return [
    topWidth / w, 0, 0, 0,
    (bottom.left * depth - top.left) / h, (bottom.y * depth - top.y) / h, 0, (depth - 1) / h,
    0, 0, 1, 0,
    top.left, top.y, 0, 1,
  ];
}
