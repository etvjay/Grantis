type Point = [number, number];

/** Smooth curve through the points (Catmull-Rom, written out as cubic beziers). */
function curve(points: Point[], tension = 0.17): string {
  let d = "";
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * tension, p1[1] + (p2[1] - p0[1]) * tension];
    const c2 = [p2[0] - (p3[0] - p1[0]) * tension, p2[1] - (p3[1] - p1[1]) * tension];
    d += `C${[...c1, ...c2, ...p2].map((n) => n.toFixed(1)).join(" ")}`;
  }
  return d;
}

// One unbroken pen stroke spelling "hello", drawn for Grantis. The pen turns sharply twice: at the
// foot of the h, so the stroke is split there to keep the corner crisp.
const RISE: Point[] = [
  [14, 196], [52, 160], [86, 104], [101, 58], [97, 29], [82, 32], [70, 66], [62, 122], [56, 204],
];
const REST: Point[] = [
  [56, 204], [66, 164], [84, 138], [103, 134], [112, 152], [108, 182], [116, 203], [138, 198],
  [164, 174], [183, 148], [176, 130], [157, 136], [146, 164], [154, 194], [180, 204], [210, 182],
  [240, 122], [255, 62], [250, 30], [236, 33], [224, 70], [218, 130], [221, 184], [238, 205],
  [264, 186], [296, 122], [311, 62], [306, 30], [292, 33], [280, 70], [274, 130], [277, 184],
  [294, 205], [318, 188], [340, 152], [364, 132], [390, 136], [402, 162], [392, 192], [366, 205],
  [344, 190], [341, 160], [358, 136], [386, 142], [414, 150], [446, 138],
];

export const HELLO_PATH = `M${RISE[0].join(" ")}${curve(RISE)}${curve(REST)}`;
