// Reads the ready-made shapes of a scene (written by models/pack.ts, where the format is described).
import { BufferAttribute, BufferGeometry, Color } from "three";
import type { Shapes } from "../models/types";
import type { Drawn } from "./drawn";

/** Positions are rounded to this many steps along each side of a shape's box, directions to this many per unit. */
export const GRID = 16383;
export const DIRECTION = 127;

export interface PackHeader {
  /** Part -> number of its shape; parts that look the same share one. */
  parts: Record<string, number>;
  shapes: { corners: number; triangles: number; edges: number; outline: number; lo: number[]; hi: number[]; painted: boolean }[];
  /** Colours as hex. */
  palette: string[];
}

export function unpack(bytes: Uint8Array): Shapes {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const header: PackHeader = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  let at = 4 + length;
  const steps = (n: number): Uint16Array => {
    const out = new Uint16Array(n);
    let v = 0;
    for (let i = 0; i < n; i++) {
      const u = bytes[at + i] | (bytes[at + n + i] << 8);
      v += u & 1 ? -((u + 1) >> 1) : u >> 1;
      out[i] = v;
    }
    at += 2 * n;
    return out;
  };
  const colours = new Float32Array(header.palette.length * 3);
  header.palette.forEach((hex, i) => new Color(`#${hex}`).toArray(colours, i * 3));

  const shapes = header.shapes.map((s): Drawn => {
    const n = s.corners;
    const position = new Float32Array(n * 3);
    for (let k = 0; k < 3; k++) {
      const step = (s.hi[k] - s.lo[k]) / GRID;
      const along = steps(n);
      for (let i = 0; i < n; i++) position[i * 3 + k] = s.lo[k] + along[i] * step;
    }
    // Four bytes a corner: the graphics card wants them in fours.
    const normal = new Int8Array(n * 4);
    for (let k = 0; k < 3; k++, at += n) for (let i = 0; i < n; i++) normal[i * 4 + k] = bytes[at + i];
    const color = s.painted ? new Float32Array(n * 3) : null;
    if (color)
      for (let i = 0; i < n; i++) {
        const c = bytes[at + i] * 3;
        color[i * 3] = colours[c];
        color[i * 3 + 1] = colours[c + 1];
        color[i * 3 + 2] = colours[c + 2];
      }
    at += n;
    const triangles = steps(s.triangles);
    const sharp = steps(s.edges);
    const far = steps(s.outline);

    const geometry = new BufferGeometry();
    const places = new BufferAttribute(position, 3);
    geometry.setAttribute("position", places);
    geometry.setAttribute("normal", new BufferAttribute(normal, 4, true));
    if (color) geometry.setAttribute("color", new BufferAttribute(color, 3));
    geometry.setIndex(new BufferAttribute(triangles, 1));
    let edges: BufferGeometry | null = null;
    if (s.edges) {
      edges = new BufferGeometry();
      edges.setAttribute("position", places);
      edges.setIndex(new BufferAttribute(sharp, 1));
    }
    const outline = new Float32Array(far.length * 3);
    far.forEach((v, i) => outline.set(position.subarray(v * 3, v * 3 + 3), i * 3));
    return { geometry, edges, outline };
  });
  return Object.fromEntries(Object.entries(header.parts).map(([part, i]) => [part, shapes[i]]));
}
