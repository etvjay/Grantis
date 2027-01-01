/**
 * Displacement field for a rounded glass slab: flat in the middle, bending light at the rim.
 * Returns -1..1 offsets for a point inside a w by h box.
 */
export function rimOffset(
  px: number,
  py: number,
  w: number,
  h: number,
  radius: number,
  depth: number,
): [number, number] {
  const r = Math.min(radius, w / 2, h / 2);
  const cx = px - w / 2;
  const cy = py - h / 2;
  const qx = Math.abs(cx) - (w / 2 - r);
  const qy = Math.abs(cy) - (h / 2 - r);

  let nx = 0;
  let ny = 0;
  let distance: number;
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    nx = qx / len;
    ny = qy / len;
    distance = r - len;
  } else if (qx > qy) {
    nx = 1;
    distance = r - qx;
  } else {
    ny = 1;
    distance = r - qy;
  }
  if (distance >= depth || distance < 0) return [0, 0];

  // Quarter-circle bevel: steep at the very edge, flat where it meets the slab.
  const k = 1 - distance / depth;
  const bend = 1 - Math.sqrt(Math.max(0, 1 - k * k));
  return [-Math.sign(cx) * nx * bend, -Math.sign(cy) * ny * bend];
}

const maps = new Map<string, string>();

/** Encodes the field as an image for feDisplacementMap (red = x, green = y, 128 = no bend). */
export function refractionMap(w: number, h: number, radius: number, depth: number): string {
  const key = [w, h, radius, depth].join();
  const known = maps.get(key);
  if (known !== undefined) return known;

  // Big sheets can use a coarser map: the browser smooths it when it stretches it back up.
  const step = w * h > 90_000 ? 3 : 2;
  const cw = Math.max(1, Math.round(w / step));
  const ch = Math.max(1, Math.round(h / step));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "";
  const image = ctx.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const [dx, dy] = rimOffset((x + 0.5) * step, (y + 0.5) * step, w, h, radius, depth);
      const i = (y * cw + x) * 4;
      image.data[i] = 128 + dx * 127;
      image.data[i + 1] = 128 + dy * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL("image/png");
  if (maps.size > 40) maps.clear();
  maps.set(key, url);
  return url;
}

/** Only Chromium engines draw SVG filters inside backdrop-filter. Others keep the frosted version. */
export function canRefract(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Chrome\/|Chromium\//.test(ua) && !/CriOS|FxiOS/.test(ua);
}
