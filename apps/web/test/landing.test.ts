import assert from "node:assert/strict";
import test from "node:test";
import { LEAVE_AFTER, SPLIT_EARLIEST, SPLIT_TAKES, dropPose } from "../src/landing/dropMotion.ts";
import { genieCut, stripMatrix } from "../src/landing/genieMath.ts";
import { rimOffset } from "../src/landing/refraction.ts";

const win = { x: 300, y: 120, w: 560, h: 480 };
const icon = { x: 640, y: 800, w: 56, h: 56 };
const near = (a: number, b: number, tolerance = 0.001) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not close to ${b}`);

/** Applies a matrix3d to a flat point, the way the browser does. */
function project(m: number[], x: number, y: number): [number, number] {
  const w = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
}

test("genie starts as the untouched window", () => {
  for (const v of [0, 0.3, 1]) {
    const cut = genieCut(0, win, icon, v);
    near(cut.y, win.y + win.h * v);
    near(cut.left, win.x);
    near(cut.right, win.x + win.w);
  }
});

test("genie ends exactly inside the dock icon", () => {
  near(genieCut(1, win, icon, 0).y, icon.y);
  near(genieCut(1, win, icon, 1).y, icon.y + icon.h);
  for (const v of [0, 0.5, 1]) {
    near(genieCut(1, win, icon, v).left, icon.x);
    near(genieCut(1, win, icon, v).right, icon.x + icon.w);
  }
});

test("genie strips land corner to corner on their cuts", () => {
  for (const t of [0, 0.2, 0.5, 0.8, 1]) {
    const top = genieCut(t, win, icon, 0.4);
    const bottom = genieCut(t, win, icon, 0.45);
    const m = stripMatrix(top, bottom, win.w, 24);
    const corners: [number, number, number, number][] = [
      [0, 0, top.left, top.y],
      [win.w, 0, top.right, top.y],
      [0, 24, bottom.left, bottom.y],
      [win.w, 24, bottom.right, bottom.y],
      // Halfway along an edge too, so a strip and the next one agree on every point they share.
      [win.w / 2, 24, (bottom.left + bottom.right) / 2, bottom.y],
    ];
    for (const [x, y, toX, toY] of corners) {
      const [px, py] = project(m, x, y);
      near(px, toX, 0.01);
      near(py, toY, 0.01);
    }
  }
});

test("glass bends light only near the rim, and always inward", () => {
  assert.deepEqual(rimOffset(200, 100, 400, 200, 24, 20), [0, 0]);
  const [left] = rimOffset(2, 100, 400, 200, 24, 20);
  const [right] = rimOffset(398, 100, 400, 200, 24, 20);
  assert.ok(left > 0.3 && right < -0.3);
  const [, top] = rimOffset(200, 2, 400, 200, 24, 20);
  assert.ok(top > 0.3);
});

test("loading drop rises from below the screen, settles, and waits for the page", () => {
  const screen = 800;
  assert.ok(dropPose(0, null, screen, 1.3, -100).y > screen / 2);
  const waiting = dropPose(6, null, screen, 1.3, -100);
  near(waiting.y, 0, 0.5);
  near(waiting.x, 0);
  assert.equal(waiting.split, 0);
  assert.ok(waiting.modes.some((m) => Math.abs(m) > 0.005), "it keeps wobbling while it waits");
});

test("loading drop has become the logo, still and in place, before the page opens", () => {
  const formed = dropPose(SPLIT_EARLIEST + SPLIT_TAKES, SPLIT_EARLIEST, 800, 1.3, -100);
  assert.equal(formed.split, 1);
  assert.equal(formed.stick, 0);
  near(formed.x, -100);
  formed.modes.forEach((m) => near(m, 0));
  assert.ok(LEAVE_AFTER > SPLIT_TAKES);
});
