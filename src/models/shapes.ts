// Small helpers for drawing real shapes (used when the site is built, see pack.ts): everything is built in scene coordinates and then moved to its part's origin.
import { BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, type Shape, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { P3 } from "./types";

export type P2 = [number, number];
export type { P3 };

/** Give every vertex a colour; `pick` can choose it from the vertex position and the direction its face looks in. */
export function paint(g: BufferGeometry, color: string | ((p: Vector3, n: Vector3) => string)): BufferGeometry {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const out = new Float32Array(pos.count * 3);
  const known = new Map<string, Color>();
  const p = new Vector3();
  const n = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const name = typeof color === "string" ? color : color(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i));
    let c = known.get(name);
    if (!c) known.set(name, (c = new Color(name)));
    c.toArray(out, i * 3);
  }
  g.setAttribute("color", new BufferAttribute(out, 3));
  return g;
}

/** One mesh out of several pieces. */
export function join(...pieces: BufferGeometry[]): BufferGeometry {
  const flat = pieces.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    f.deleteAttribute("uv");
    return f;
  });
  const merged = mergeGeometries(flat);
  if (!merged) throw new Error("pieces do not match: paint all of them or none");
  for (const g of new Set([...pieces, ...flat])) g.dispose();
  return merged;
}

/** Move a shape drawn in scene coordinates so that `origin` becomes its own (0, 0, 0). */
export const about = (origin: P3, g: BufferGeometry): BufferGeometry => g.translate(-origin[0], -origin[1], -origin[2]);

/** A flat outline (x, y) pushed from z0 to z1. */
export function slabZ(shape: Shape, z0: number, z1: number, curveSegments = 28): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments });
  return toCreasedNormals(g.translate(0, 0, z0), 0.6);
}

/** A flat outline seen from above, in (x, distance behind the cut plane), pushed from y0 to y1. */
export function slabY(shape: Shape, y0: number, y1: number, curveSegments = 36): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments });
  return toCreasedNormals(g.rotateX(-Math.PI / 2).translate(0, y0, 0), 0.6);
}

/** A flat outline in (distance behind the cut plane, y), pushed from x0 to x1. */
export function slabX(shape: Shape, x0: number, x1: number, curveSegments = 24): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments });
  return toCreasedNormals(g.rotateY(Math.PI / 2).translate(x0, 0, 0), 0.6);
}

/** Turned on a lathe around y: profile as (radius, y). */
export function turned(profile: P2[], segments = 40): BufferGeometry {
  return toCreasedNormals(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments), 0.6);
}

/** A round bar between two points on the same axis. */
export function bar(axis: "x" | "y" | "z", radius: number, from: number, to: number, at: P2, segments = 32): BufferGeometry {
  const g = new CylinderGeometry(radius, radius, Math.abs(to - from), segments);
  const mid = (from + to) / 2;
  if (axis === "x") return g.rotateZ(-Math.PI / 2).translate(mid, at[0], at[1]);
  if (axis === "z") return g.rotateX(Math.PI / 2).translate(at[0], at[1], mid);
  return g.translate(at[0], mid, at[1]);
}

/** A pipe along points; `tight` keeps corners close to the points. */
export function pipe(points: P3[], radius: number, closed = false, sides = 10, tight = 0.12): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, "catmullrom", tight);
  return new TubeGeometry(curve, points.length * 10, radius, sides, closed);
}

/** A coil spring standing on y0. */
export function coil(x: number, z: number, y0: number, y1: number, radius: number, wire: number, turns: number): BufferGeometry {
  const pts: P3[] = [];
  const n = Math.round(turns * 14);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * turns * Math.PI * 2;
    pts.push([x + Math.cos(a) * radius, y0 + wire + (y1 - y0 - 2 * wire) * (i / n), z + Math.sin(a) * radius]);
  }
  const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)));
  return new TubeGeometry(curve, n, wire, 6);
}

/** Outline of a set of circles wrapped tightly together, as points (used for belts). */
export function wrapCircles(circles: { x: number; y: number; r: number }[]): Vector2[] {
  const pts = circles.flatMap((c) => Array.from({ length: 36 }, (_, i) => new Vector2(c.x + c.r * Math.cos((i / 36) * 2 * Math.PI), c.y + c.r * Math.sin((i / 36) * 2 * Math.PI))));
  pts.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vector2, a: Vector2, b: Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Vector2[]) => {
    const h: Vector2[] = [];
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

export function hole(x: number, y: number, r: number): Path {
  const p = new Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
}
