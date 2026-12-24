// The light of a bright studio as a formula: a big soft window above and in front, a dimmer one on the left, a pale floor.
// Rounded and metal parts reflect it. No picture is downloaded.
//
// Dull surfaces need blurred copies of the light, one per roughness. three.js can work them out on the graphics card, but
// that takes hundreds of samples for every point, before the first picture, on every visit. So it is done once, when the
// site is built (vite.config.ts), and the page only unpacks the result (studio-light.ts).
import { SIZES, toByte } from "./studio-light";

const far = (a: number, b: number) => Math.sqrt(a * a + b * b);
const soft = (d: number, r: number) => Math.max(0, 1 - (d / r) ** 2) ** 2;

/** Brightness seen in a direction (unit vector). */
export function brightness(x: number, y: number, z: number): number {
  // 0.5 looks along +x, 0.75 along +z (the side the models are cut open on), 0 along -x; `up` runs from -0.5 to 0.5.
  const around = Math.atan2(z, x) / (2 * Math.PI) + 0.5;
  const up = Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI;
  const gap = (at: number) => Math.min(Math.abs(around - at), 1 - Math.abs(around - at));
  const base = up > 0 ? 0.75 + 0.7 * up * 2 : 0.62 + 0.26 * up * 2;
  const window1 = 4.6 * soft(far(gap(0.69) * 1.7, up - 0.2), 0.26);
  const window2 = 2.2 * soft(far(gap(0.96) * 2, up - 0.14), 0.18);
  return base + window1 + window2 + 2.6 * soft(0.5 - up, 0.16);
}

/** The roughness three.js expects at a level. */
const roughnessAt = (level: number) => 1 - Math.sqrt(1 - level / (SIZES.length - 1));

/** World direction of a point on a cube face (u to the right, v down); x is mirrored, as three.js does for loaded cube maps. */
function directionOf(face: number, u: number, v: number): [number, number, number] {
  const [x, y, z] = [[1, -v, -u], [-1, -v, u], [u, 1, v], [u, -1, -v], [u, -v, 1], [-u, -v, -1]][face];
  const n = Math.hypot(x, y, z);
  return [-x / n, y / n, z / n];
}

/** Light arriving around a direction, weighted the way a surface of this roughness reflects it (seen head-on). */
function blurred(n: [number, number, number], roughness: number): number {
  if (roughness < 0.001) return brightness(...n);
  const a2 = roughness ** 4;
  const side: [number, number, number] = Math.abs(n[2]) < 0.99 ? [n[1], -n[0], 0] : [0, n[2], -n[1]];
  const s = Math.hypot(...side);
  const t = side.map((v) => v / s);
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  let sum = 0;
  let weight = 0;
  const RINGS = 18;
  const AROUND = 18;
  for (let i = 0; i < RINGS; i++) {
    const x = (i + 0.5) / RINGS;
    const q = 1 / (1 - x + a2 * x);
    const cos = (1 - x - a2 * x) * q;
    if (cos <= 0) continue;
    const sin = 2 * Math.sqrt(a2) * Math.sqrt(x * (1 - x)) * q;
    for (let k = 0; k < AROUND; k++) {
      const p = ((k + (i % 2) / 2) / AROUND) * 2 * Math.PI;
      const c = sin * Math.cos(p);
      const d = sin * Math.sin(p);
      sum += cos * brightness(n[0] * cos + t[0] * c + b[0] * d, n[1] * cos + t[1] * c + b[1] * d, n[2] * cos + t[2] * c + b[2] * d);
      weight += cos;
    }
  }
  return sum / weight;
}

/**
 * All levels, all faces, as text: a letter a point, for the step from the point before (28 up or down from "?"), or "~" and
 * two hex digits for a larger jump. Neighbours are alike, so the text is mostly the same few letters and compresses well.
 */
export function bakeLight(): string {
  let out = "";
  let before = 128;
  SIZES.forEach((size, level) => {
    for (let face = 0; face < 6; face++)
      for (let y = 0; y < size; y++)
        for (let i = 0; i < size; i++) {
          // Every other row backwards: the next point is always a neighbour.
          const x = y % 2 ? size - 1 - i : i;
          const b = toByte(blurred(directionOf(face, ((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1), roughnessAt(level)));
          const d = b - before;
          out += Math.abs(d) <= 28 ? String.fromCharCode(63 + d) : `~${b.toString(16).padStart(2, "0")}`;
          before = b;
        }
  });
  return out;
}
