// The pin tumbler lock as numbers: how far the key is in and how far the plug has turned decide every pin's place.
// Each pin simply rests on whatever part of the key is under it. Plain maths: tested in Node.

export const LOCK = {
  /** Axis of the plug (it runs along x). */
  axisY: 0.32,
  plugR: 0.18,
  /** The line between plug and housing, seen at the pins. */
  shearY: 0.5,
  pinX: [0.16, 0.23, 0.3, 0.37, 0.44],
  /** Height of the key under each pin when the key is fully in. */
  cuts: [0.4, 0.34, 0.42, 0.36, 0.38],
  pinR: 0.0165,
  /** Where a key pin's tip hangs when there is no key. */
  restY: 0.29,
  driver: 0.17,
  /** Closed top end of the pin channels: the springs push against it. */
  capY: 0.8,
  keyBottom: 0.235,
  keyTop: 0.435,
  shoulderX: 0.045,
  tipX: 0.49,
  /** How far the key travels from outside to fully in. */
  slide: 0.475,
  /** Largest turn shown, degrees. */
  turn: 60,
} as const;

const FLAT = 0.01;
const SLOPE = 1.7;

/** Top edge of the key at a place along it (measured when the key is fully in); -Infinity past its tip. */
export function keyHeight(x: number): number {
  if (x > LOCK.tipX) return -Infinity;
  let h: number = LOCK.keyTop;
  LOCK.pinX.forEach((px, i) => {
    h = Math.min(h, LOCK.cuts[i] + Math.max(0, Math.abs(x - px) - FLAT) * SLOPE);
  });
  // The tip is a ramp: it slides under the pins and starts lifting them.
  return Math.min(h, 0.3 + (LOCK.tipX - x) * 2.6);
}

export interface LockPose {
  /** Position of the key: 0 = fully in, negative = pulled out to the left. */
  keyX: number;
  /** Turn of the plug, radians. */
  turn: number;
  /** Bottom end of each key pin, before the turn. */
  tips: number[];
  /** Where each key pin ends and its driver pin begins. */
  splits: number[];
  /** How many splits sit on the shear line. */
  aligned: number;
  /** Nothing crosses the line: the plug can turn. */
  free: boolean;
}

/** `inserted` 0..1, `turned` 0..1. The plug only turns if every split is on the line. */
export function lockPose(inserted: number, turned: number): LockPose {
  const keyX = -(1 - Math.min(1, Math.max(0, inserted))) * LOCK.slide;
  const tips = LOCK.pinX.map((px) => {
    let h: number = LOCK.restY;
    // The pin's tip is rounded: it touches the key over a few hundredths.
    for (let d = -0.006; d <= 0.0061; d += 0.002) h = Math.max(h, keyHeight(px + d - keyX));
    return h;
  });
  const splits = tips.map((t, i) => t + keyPinLength(i));
  const aligned = splits.filter((s) => Math.abs(s - LOCK.shearY) < 0.0015).length;
  const free = aligned === LOCK.pinX.length;
  return { keyX, turn: free ? (Math.min(1, Math.max(0, turned)) * LOCK.turn * Math.PI) / 180 : 0, tips, splits, aligned, free };
}

/** Each key pin is as long as its cut is deep: that is what makes one key right and the others wrong. */
export const keyPinLength = (i: number) => LOCK.shearY - LOCK.cuts[i];

// ---------- the bar: one number from "key outside" to "plug turned" ----------

export const STAGES = { inBy: 0.5, turnFrom: 0.72 } as const;
export function lockAt(position: number): LockPose {
  const p = Math.min(1, Math.max(0, position));
  return lockPose(p / STAGES.inBy, (p - STAGES.turnFrom) / (1 - STAGES.turnFrom));
}
