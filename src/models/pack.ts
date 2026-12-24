// Turns the drawn shapes of a scene into one small file when the site is built, so that the visitor's browser does not have
// to cut, turn and outline them before the first picture. Read back by viewer/unpack.ts.
//
// File: header length (4 bytes), header (JSON), then for every shape, one after the other:
//   corner positions (14 bits each, as steps from the corner before), directions (one byte per axis), colour numbers,
//   triangles, sharp edges and outermost corners (all as corner numbers, again as steps). Steps are stored as two rows of
//   bytes, low and high: rows of similar bytes compress well.
import type { BufferGeometry } from "three";
import { Color } from "three";
import { drawn } from "../viewer/drawn";
import { DIRECTION, GRID, type PackHeader } from "../viewer/unpack";
import { builders } from "./builders";
import { models } from "./index";

const steps = (values: number[]): Uint8Array => {
  const out = new Uint8Array(values.length * 2);
  let before = 0;
  values.forEach((v, i) => {
    const d = v - before;
    before = v;
    const u = d < 0 ? -2 * d - 1 : 2 * d;
    if (u > 0xffff) throw new Error("a step does not fit into two bytes");
    out[i] = u & 255;
    out[values.length + i] = u >> 8;
  });
  return out;
};

function packShape(g: BufferGeometry, edges: BufferGeometry | null, outline: Float32Array, palette: Map<string, number>) {
  const P = g.getAttribute("position");
  const N = g.getAttribute("normal");
  const C = g.getAttribute("color");
  g.computeBoundingBox();
  const lo = g.boundingBox!.min.toArray();
  const hi = g.boundingBox!.max.toArray();
  const on = (v: number, k: number) => (hi[k] > lo[k] ? Math.round(((v - lo[k]) / (hi[k] - lo[k])) * GRID) : 0);
  const corners = new Map<string, number>();
  /** The first corner at a place, whatever its direction and colour: edges and outline only need the place. */
  const places = new Map<string, number>();
  const pos: number[][] = [[], [], []];
  const nor: number[][] = [[], [], []];
  const col: number[] = [];
  const triangles: number[] = [];
  const colour = new Color();
  const count = g.index ? g.index.count : P.count;
  for (let i = 0; i < count; i++) {
    const v = g.index ? g.index.getX(i) : i;
    const p = [0, 1, 2].map((k) => on(P.getComponent(v, k), k));
    const n = [0, 1, 2].map((k) => Math.round(N.getComponent(v, k) * DIRECTION));
    const hex = C ? colour.fromBufferAttribute(C, v).getHexString() : "ffffff";
    if (!palette.has(hex)) palette.set(hex, palette.size);
    const c = palette.get(hex)!;
    const key = `${p} ${n} ${c}`;
    let at = corners.get(key);
    if (at === undefined) {
      at = corners.size;
      corners.set(key, at);
      if (!places.has(`${p}`)) places.set(`${p}`, at);
      for (const k of [0, 1, 2]) {
        pos[k].push(p[k]);
        nor[k].push(n[k]);
      }
      col.push(c);
    }
    triangles.push(at);
  }
  if (corners.size > 0xffff || palette.size > 256) throw new Error("shape too large for the file format");
  const find = (from: ArrayLike<number>) =>
    Array.from({ length: from.length / 3 }, (_, i) => {
      const at = places.get(`${[0, 1, 2].map((k) => on(from[i * 3 + k], k))}`);
      if (at === undefined) throw new Error("an edge or outline point is not a corner of its shape");
      return at;
    });
  const sharp = edges ? find(edges.getAttribute("position").array) : [];
  const far = find(outline);
  return {
    size: { corners: corners.size, triangles: triangles.length, edges: sharp.length, outline: far.length, lo, hi, painted: !!C },
    data: [...pos.map(steps), ...nor.map((v) => Uint8Array.from(v, (x) => x & 255)), Uint8Array.from(col), steps(triangles), steps(sharp), steps(far)],
  };
}

export function pack(id: string): Uint8Array {
  const palette = new Map<string, number>();
  const header: PackHeader = { parts: {}, shapes: [], palette: [] };
  const data: Uint8Array[] = [];
  const done = new Map<unknown, number>();
  for (const [part, make] of Object.entries(builders[id])) {
    if (!done.has(make)) {
      const look = drawn(make, make, models[id].finish?.[part]?.edges ?? true);
      const packed = packShape(look.geometry, look.edges, look.outline, palette);
      done.set(make, header.shapes.length);
      header.shapes.push(packed.size);
      data.push(...packed.data);
    }
    header.parts[part] = done.get(make)!;
  }
  header.palette = [...palette.keys()];
  const head = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(4 + head.length + data.reduce((n, d) => n + d.length, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const d of data) {
    out.set(d, at);
    at += d.length;
  }
  return out;
}

export const packAll = (): Record<string, Uint8Array> => Object.fromEntries(Object.keys(builders).map((id) => [id, pack(id)]));
