// Framing: from the real outline of a model, work out where the camera must stand so that every point of it,
// in every step, lands inside the free part of the stage with a margin. Plain maths, no WebGL: tested in Node.

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Direction {
  /** Degrees around the vertical axis; 0 looks along -z, 90 along -x. */
  az: number;
  /** Degrees above the horizon. */
  el: number;
}

export interface Viewport {
  width: number;
  height: number;
  insets: Insets;
  /** Free space kept on every side of the model, in pixels. */
  margin: number;
}

export interface Fit {
  /** Camera distance from the target. */
  distance: number;
  /** How far to slide the picture (pixels, y up) so the model sits in the middle of the free area. */
  shiftX: number;
  shiftY: number;
}

export type XYZ = [number, number, number];

/** x, y, z, x, y, z, ... */
export type Points = Float32Array | number[];

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Roughly even directions on a sphere (golden spiral). */
export function sphereDirections(n: number): Points {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    out.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
  }
  return out;
}

/** The points that stick out furthest in any of the given directions: a small stand-in for the full outline. */
export function outline(points: Points, directions: Points): Float32Array {
  const keep = new Set<number>();
  for (let d = 0; d < directions.length; d += 3) {
    let best = -Infinity;
    let at = 0;
    for (let i = 0; i < points.length; i += 3) {
      const v = points[i] * directions[d] + points[i + 1] * directions[d + 1] + points[i + 2] * directions[d + 2];
      if (v > best) {
        best = v;
        at = i;
      }
    }
    keep.add(at);
  }
  const out = new Float32Array(keep.size * 3);
  let k = 0;
  for (const i of keep) out.set([points[i], points[i + 1], points[i + 2]], k++ * 3);
  return out;
}

export function centreOf(points: Points): XYZ {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i++) {
    const a = i % 3;
    if (points[i] < lo[a]) lo[a] = points[i];
    if (points[i] > hi[a]) hi[a] = points[i];
  }
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
}

/** Unit vector from the target to the camera. */
export function towards(dir: Direction): XYZ {
  const az = (dir.az * Math.PI) / 180;
  const el = (dir.el * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

/** Points in the camera's own axes (right, up, towards the camera), relative to the target. */
function inCameraAxes(points: Points, target: XYZ, dir: Direction): Float32Array {
  const [bx, by, bz] = towards(dir);
  const az = (dir.az * Math.PI) / 180;
  const rx = Math.cos(az);
  const rz = -Math.sin(az);
  // up = back x right
  const ux = by * rz;
  const uy = bz * rx - bx * rz;
  const uz = -by * rx;
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - target[0];
    const y = points[i + 1] - target[1];
    const z = points[i + 2] - target[2];
    out[i] = x * rx + z * rz;
    out[i + 1] = x * ux + y * uy + z * uz;
    out[i + 2] = x * bx + y * by + z * bz;
  }
  return out;
}

export interface Span {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** Where the points land, in pixels from the centre of the viewport (y up), for a camera at `distance`. */
function span(cam: Float32Array, distance: number, focal: number): Span {
  const s = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  for (let i = 0; i < cam.length; i += 3) {
    const k = focal / (distance - cam[i + 2]);
    const x = cam[i] * k;
    const y = cam[i + 1] * k;
    if (x < s.left) s.left = x;
    if (x > s.right) s.right = x;
    if (y < s.bottom) s.bottom = y;
    if (y > s.top) s.top = y;
  }
  return s;
}

export function fitView(points: Points, target: XYZ, dir: Direction, fovDeg: number, vp: Viewport): Fit {
  const cam = inCameraAxes(points, target, dir);
  const focal = vp.height / 2 / Math.tan((fovDeg * Math.PI) / 360);
  // A stage squeezed to almost nothing still needs a positive area to aim at.
  const w = Math.max(40, vp.width - vp.insets.left - vp.insets.right - 2 * vp.margin);
  const h = Math.max(40, vp.height - vp.insets.top - vp.insets.bottom - 2 * vp.margin);
  let nearest = -Infinity;
  for (let i = 2; i < cam.length; i += 3) if (cam[i] > nearest) nearest = cam[i];
  let lo = nearest + 0.05;
  let hi = nearest + 60;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const s = span(cam, mid, focal);
    if (s.right - s.left <= w && s.top - s.bottom <= h) hi = mid;
    else lo = mid;
  }
  const s = span(cam, hi, focal);
  return {
    distance: hi,
    shiftX: (vp.insets.left - vp.insets.right) / 2 - (s.left + s.right) / 2,
    shiftY: (vp.insets.bottom - vp.insets.top) / 2 - (s.bottom + s.top) / 2,
  };
}

/** Free pixels left between the model and each side of the stage for a given fit (negative: cut off). */
export function clearances(points: Points, target: XYZ, dir: Direction, fovDeg: number, vp: Viewport, fit: Fit): Span {
  const focal = vp.height / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const s = span(inCameraAxes(points, target, dir), fit.distance, focal);
  return {
    left: vp.width / 2 + s.left + fit.shiftX,
    right: vp.width / 2 - s.right - fit.shiftX,
    bottom: vp.height / 2 + s.bottom + fit.shiftY,
    top: vp.height / 2 - s.top - fit.shiftY,
  };
}
