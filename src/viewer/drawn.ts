// Shapes are worked out once per page and shared by every viewer on it (hero, thumbnails, explorer).
import { type BufferGeometry, EdgesGeometry } from "three";
import { outline, sphereDirections } from "./framing";

export interface Drawn {
  geometry: BufferGeometry;
  /** Thin lines along sharp edges; missing for round things. */
  edges: BufferGeometry | null;
  /** The points that stick out furthest, for framing. */
  outline: Float32Array;
}

const DIRECTIONS = sphereDirections(60);
const cache = new Map<unknown, Drawn>();

/** `key` is what makes the shape unique: the function that builds it, or the name of a plain shape. */
export function drawn(key: unknown, build: () => BufferGeometry, withEdges: boolean): Drawn {
  let d = cache.get(key);
  if (!d) {
    const geometry = build();
    d = { geometry, edges: withEdges ? new EdgesGeometry(geometry, 32) : null, outline: outline(geometry.getAttribute("position").array as Float32Array, DIRECTIONS) };
    cache.set(key, d);
  }
  return d;
}

/**
 * Free a shape's memory on the graphics card. The numbers stay cached; another viewer that still shows the shape
 * uploads it again by itself.
 */
export function release(d: Drawn) {
  d.geometry.dispose();
  d.edges?.dispose();
}
