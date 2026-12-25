import type { Scene, Vec3 } from "./scene";

/** The page before the first step: the whole thing at work, without a stop. The steps then take it apart. */
export const WHOLE = -1;

/** Where each part sits at a step: base positions with every move up to and including that step applied; WHOLE: the base positions. */
export function positionsAt(scene: Scene, step: number): Map<string, Vec3> {
  if (!Number.isInteger(step) || step < WHOLE || step >= scene.steps.length) throw new RangeError(`step ${step} out of range`);
  const pos = new Map<string, Vec3>(scene.parts.map((p) => [p.id, p.pos]));
  for (const s of scene.steps.slice(0, step + 1)) for (const m of s.moves ?? []) pos.set(m.part, m.pos);
  return pos;
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export function pathLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

/** Point at fraction t of the path length; t wraps around (looping flow). */
export function pointAt(points: Vec3[], t: number): Vec3 {
  const total = pathLength(points);
  if (total === 0) return points[0];
  let remaining = (((t % 1) + 1) % 1) * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = dist(a, b);
    if (remaining <= seg) {
      const f = seg === 0 ? 0 : remaining / seg;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
    remaining -= seg;
  }
  return points[points.length - 1];
}
