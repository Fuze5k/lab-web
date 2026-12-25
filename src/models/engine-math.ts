// The four-stroke cycle as numbers: one crank angle in, every part's place out. Nothing here is animated by hand,
// so the crank, rod, piston, camshafts, valves, spark and gas cannot drift apart. Plain maths: tested in Node.
//
// Angle: degrees of crank rotation in one cycle, 0..720. 0 = piston at the top, start of intake.
// 0-180 intake, 180-360 compression, 360-540 power, 540-720 exhaust.
// Lengths are in scene units (see spec/FORMAT.md); the crankshaft lies along z, the cylinder along y.

export const CYCLE = 720;
export const STROKE = 180;

export const ENGINE = {
  /** Height of the crankshaft's centre line. */
  crankY: 0.2,
  /** Crank throw: distance from the crankshaft's centre line to the crank pin. */
  throw: 0.11,
  /** Connecting rod, eye to eye. */
  rod: 0.36,
  bore: 0.13,
  /** Piston crown above the piston pin, skirt below it. */
  crown: 0.06,
  skirt: 0.07,
  /** Flat roof of the combustion chamber. */
  roof: 0.77,
  valveX: 0.07,
  valveHead: 0.045,
  /** How far a fully open valve drops. */
  lift: 0.032,
  /** Height of the middle of the intake and exhaust pipes. */
  portY: 0.855,
  /** Top of a closed valve's stem, where the cam touches it. The tip is a dome of radius tipR. */
  stemTop: 0.997,
  tipR: 0.0075,
  camBase: 0.024,
  /** The plate the spring pushes on: its radius, how far below the tip its top edge sits (clear of the cam), its thickness. */
  retainer: { r: 0.018, down: 0.018, thick: 0.006 },
} as const;

export const CAM_Y = ENGINE.stemTop + ENGINE.camBase;
export const HEAD_TOP = 0.915;
/** Where a valve spring stands and how long it is while the valve is shut. */
export const SPRING = { base: HEAD_TOP, rest: ENGINE.stemTop - ENGINE.retainer.down - ENGINE.retainer.thick - HEAD_TOP } as const;

/** Crank degrees at which the plug fires: a little before the top, because the burn takes time. */
export const SPARK_AT = 350;
const SPARK_FOR = 34;
/** The flame has crossed the whole chamber by here. */
const BURN_END = 395;

const rad = (d: number) => (d * Math.PI) / 180;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrap = (deg: number) => ((deg % CYCLE) + CYCLE) % CYCLE;

export type StrokeIndex = 0 | 1 | 2 | 3;
export const strokeOf = (deg: number): StrokeIndex => Math.floor(wrap(deg) / STROKE) as StrokeIndex;

/** Valve timing, simplified: each valve opens at the start of its own stroke and is shut again by the end of it. */
const OPEN: Record<"intake" | "exhaust", [number, number]> = { intake: [0, 180], exhaust: [540, 720] };

/** 0 (shut) to 1 (fully open). */
export function valveOpening(which: "intake" | "exhaust", deg: number): number {
  const a = wrap(deg);
  const [from, to] = OPEN[which];
  if (a <= from || a >= to) return 0;
  return Math.sin((Math.PI * (a - from)) / (to - from)) ** 2;
}

export interface EnginePose {
  /** Position inside the cycle, 0..720. */
  deg: number;
  stroke: StrokeIndex;
  /** Crank pin centre. */
  pin: [number, number];
  /** Piston pin centre: always on the cylinder's axis. */
  pistonY: number;
  /** Top face of the piston. */
  crownY: number;
  /** Rotation of the connecting rod about z, radians (0 = upright). */
  rodTilt: number;
  /** Rotation of the crank about z, radians (0 = pin at the top). */
  crankTurn: number;
  /** Rotation of the camshafts: half the crank's. */
  camTurn: number;
  /** How far each valve is pushed down. */
  intakeLift: number;
  exhaustLift: number;
  /** -1 going down, +1 going up. */
  direction: -1 | 1;
  /** 0..1 brightness of the spark. */
  spark: number;
  /** 0..1 how much of the mixture has burned. */
  burned: number;
  /** Gas volume, 1 = at the bottom. */
  volume: number;
}

export function pose(degrees: number): EnginePose {
  const e = ENGINE;
  const deg = wrap(degrees);
  const a = rad(degrees);
  // The crank turns clockwise seen from the front (+z).
  const pin: [number, number] = [e.throw * Math.sin(a), e.crankY + e.throw * Math.cos(a)];
  const pistonY = pin[1] + Math.sqrt(e.rod ** 2 - pin[0] ** 2);
  const crownY = pistonY + e.crown;
  const bottomCrown = e.crankY - e.throw + e.rod + e.crown;
  const stroke = strokeOf(deg);
  return {
    deg,
    stroke,
    pin,
    pistonY,
    crownY,
    rodTilt: Math.atan2(pin[0], pistonY - pin[1]),
    crankTurn: -a,
    camTurn: -a / 2,
    intakeLift: e.lift * valveOpening("intake", deg),
    exhaustLift: e.lift * valveOpening("exhaust", deg),
    direction: stroke === 0 || stroke === 2 ? -1 : 1,
    spark: deg >= SPARK_AT && deg < SPARK_AT + SPARK_FOR ? 1 - (deg - SPARK_AT) / SPARK_FOR : 0,
    burned: deg < SPARK_AT ? 0 : smooth(SPARK_AT, BURN_END, deg),
    volume: (e.roof - crownY) / (e.roof - bottomCrown),
  };
}

/** How far the cam pushes the stem down when its nose is `phi` degrees (of cam rotation) away from it. */
export function camLift(phi: number): number {
  // The nose is over the stem when the valve is fully open; the valve stays open for half a stroke of cam rotation
  // (90 degrees of the cam = 180 of the crank).
  const d = Math.abs(((((phi + 180) % 360) + 360) % 360) - 180);
  return d < 45 ? ENGINE.lift * Math.cos((Math.PI * d) / 90) ** 2 : 0;
}

/**
 * The cam's outline around its own centre, nose at `nose` degrees. It is the shape that the domed tip of the stem leaves
 * free when it goes once round the cam: take the path of the dome's centre and step inwards by the dome's radius.
 */
export function camOutline(nose: number, step = 3): [number, number][] {
  const out: [number, number][] = [];
  for (let phi = -180; phi < 180; phi += step) {
    const r = ENGINE.camBase + ENGINE.tipR + camLift(phi);
    const slope = Math.abs(phi) < 45 ? -2 * ENGINE.lift * Math.sin((Math.PI * phi) / 45) : 0;
    const n = Math.hypot(r, slope);
    const along = r - (ENGINE.tipR * r) / n;
    const across = (ENGINE.tipR * slope) / n;
    const a = rad(phi + nose);
    out.push([along * Math.cos(a) - across * Math.sin(a), along * Math.sin(a) + across * Math.cos(a)]);
  }
  return out;
}

/** Crank angle at which each valve is fully open. */
export const FULLY_OPEN = { intake: 90, exhaust: 630 } as const;

// ---------- gas ----------

export type GasState = "outside" | "entering" | "inside" | "leaving" | "gone";
export interface Puff {
  state: GasState;
  /** Progress along the port while entering or leaving, 0..1. */
  t: number;
}

/**
 * One gas dot. `order` (0..1) says when it is drawn in and pushed out: the first in line enters early and leaves late.
 * The amount inside follows the volume above the piston.
 */
export function puff(order: number, degrees: number): Puff {
  const deg = wrap(degrees);
  const TRAVEL = 55;
  const enter = 12 + order * 112;
  if (deg < enter) return { state: "outside", t: 0 };
  if (deg < enter + TRAVEL) return { state: "entering", t: (deg - enter) / TRAVEL };
  const leave = 548 + (1 - order) * 112;
  if (deg < leave) return { state: "inside", t: 1 };
  if (deg < leave + TRAVEL) return { state: "leaving", t: (deg - leave) / TRAVEL };
  return { state: "gone", t: 1 };
}

// ---------- playing a stroke ----------

/** Seconds: one stroke in slow motion, a pause to look at it, then the stroke starts over. `lively`: a stroke of the whole engine running. */
export const PACE = { slow: 3.4, pause: 1.1, quick: 0.55, steady: 1.5, lively: 0.8 } as const;

/** What each step shows in slow motion. The spark belongs to "power", so that step begins a little before the top. */
export const SHOWN: [number, number][] = [
  [0, 180],
  [180, SPARK_AT - 5],
  [SPARK_AT - 5, 540],
  [540, 720],
];

/** The step whose stroke this angle belongs to. */
export const strokeShownAt = (deg: number): StrokeIndex => SHOWN.findIndex(([from, to]) => wrap(deg) >= from && wrap(deg) < to) as StrokeIndex;

/**
 * Where the crank is after `dt` more seconds. `focus` is the stroke a step is about: it is played slowly, held for a
 * moment, and then begins again; the other strokes are never run through. Coming from the stroke before it, the crank
 * runs on quickly to where the stroke begins. `focus` null: run evenly.
 * `ended`: the stroke (or the whole cycle) has been shown once; for a stroke the angle has jumped back to its start.
 */
export function advance(degrees: number, dt: number, focus: StrokeIndex | null, paused: number): { deg: number; paused: number; ended: boolean } {
  const deg = wrap(degrees);
  if (focus === null) {
    const next = deg + (dt * STROKE) / PACE.steady;
    return { deg: wrap(next), paused: 0, ended: next >= CYCLE };
  }
  const [from, to] = SHOWN[focus];
  // Stop a hair before the end, so that the pause still belongs to the stroke it closes.
  const stop = to - 0.01;
  if (paused > 0) return paused > dt ? { deg, paused: paused - dt, ended: false } : { deg: from, paused: 0, ended: true };
  if (deg >= from && deg <= stop) {
    const next = deg + (dt * STROKE) / PACE.slow;
    return next < stop ? { deg: next, paused: 0, ended: false } : { deg: stop, paused: PACE.pause, ended: false };
  }
  const ahead = wrap(from - deg);
  return { deg: wrap(deg + Math.min(ahead, (dt * STROKE) / PACE.quick)), paused: 0, ended: false };
}
