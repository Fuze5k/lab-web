// The heat pump's shapes: a house without its front wall on the left, the outdoor unit in an open casing on the right, one
// closed loop of refrigerant between them. Built when the site is built (see pack.ts).
import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Shape, SphereGeometry, type Vector3 } from "three";
import { bar, join, type P2, type P3, paint, slabX, slabZ, turned } from "./shapes";

const Z = -0.06;
/** Heights of the four runs of each coil. */
const TOP = 0.53;
const UPPER = 0.407;
const LOWER = 0.283;
const LOW = 0.16;
/** Compressor and valve stand above each other; then the outdoor coil; then the fan. */
const UNIT = 0.17;
const COIL = 0.36;
const FAN = 0.475;
const IN: P2 = [-0.3, -0.1];
const TUBE = 0.0125;

/** Warm side of the loop, in the order the refrigerant takes it. The scene file's flow uses the same points. */
export const HOT: P3[] = ([[UNIT - 0.07, TOP], [IN[0], TOP], [IN[0], UPPER], [IN[1], UPPER], [IN[1], LOWER], [IN[0], LOWER], [IN[0], LOW], [UNIT - 0.05, LOW]] as P2[]).map(([x, y]) => [x, y, Z]);
export const COLD: P3[] = [[UNIT + 0.05, LOW, Z], [COIL, LOW, Z], [COIL, LOW, 0.07], [COIL, LOWER, 0.07], [COIL, LOWER, -0.19], [COIL, UPPER, -0.19], [COIL, UPPER, 0.07], [COIL, TOP, 0.07], [COIL, TOP, Z], [UNIT + 0.07, TOP, Z]];

/** A colour between two others, in a few steps: every distinct colour costs an entry in the packed file. */
const shade = (a: string, b: string, t: number) => `#${new Color(a).lerp(new Color(b), Math.round(Math.min(1, Math.max(0, t)) * 12) / 12).getHexString()}`;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const outline = (pts: P2[], hole?: P2[]) => {
  const draw = (list: P2[]) => {
    const s = new Shape();
    list.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  };
  const s = draw(pts);
  if (hole) s.holes.push(draw(hole));
  return s;
};

/** Straight runs with round corners. */
function loop(points: P3[], tint: (p: Vector3) => string): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  points.forEach((p, i) => {
    pieces.push(new SphereGeometry(TUBE, 14, 10).translate(...p));
    if (!i) return;
    const q = points[i - 1];
    const axis = p[0] !== q[0] ? 0 : p[1] !== q[1] ? 1 : 2;
    const g = new CylinderGeometry(TUBE, TUBE, Math.abs(p[axis] - q[axis]), 14);
    if (axis === 0) g.rotateZ(Math.PI / 2);
    if (axis === 2) g.rotateX(Math.PI / 2);
    pieces.push(g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2));
  });
  return paint(join(...pieces), tint);
}

// The house: from the left wall to the right one, up to the eaves, up to the ridge, back to the rear wall.
const HOUSE = { x0: -0.585, x1: -0.03, eaves: 0.64, ridge: 0.92, back: -0.28 } as const;
const RIDGE_X = (HOUSE.x0 + HOUSE.x1) / 2;
const WINDOW = { x0: -0.535, x1: -0.375, y0: 0.33, y1: 0.53 } as const;

function house(): BufferGeometry {
  const { x0, x1, eaves, ridge, back } = HOUSE;
  const w = WINDOW;
  const t = 0.022;
  const wall = "#efe3d0";
  const cut = (body: string, face: string) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.001 ? face : body);
  const rear = outline([[x0, 0.02], [x1, 0.02], [x1, eaves], [RIDGE_X, ridge], [x0, eaves]], [[w.x0, w.y0], [w.x0, w.y1], [w.x1, w.y1], [w.x1, w.y0]]);
  // Two slopes with a little overhang.
  const over = 0.03;
  const fall = (ridge - eaves) / (RIDGE_X - x0);
  const roof = outline([[x0 - over, eaves - over * fall], [RIDGE_X, ridge], [x1 + over, eaves - over * fall], [x1 + over, eaves - over * fall + 0.032], [RIDGE_X, ridge + 0.034], [x0 - over, eaves - over * fall + 0.032]]);
  const wood = "#fbf7ef";
  const midX = (w.x0 + w.x1) / 2;
  const midY = (w.y0 + w.y1) / 2;
  const sofa = "#5f8f9d";
  const soft = "#79a7b4";
  return join(
    paint(slabZ(rear, back, back + 0.016), wall),
    paint(box(x0, x0 + t, 0.02, eaves + 0.004, back, 0), cut(wall, "#b08d5b")),
    paint(box(x1 - t, x1, 0.02, eaves + 0.004, back, 0), cut(wall, "#b08d5b")),
    paint(slabZ(roof, back - 0.02, 0), cut("#c2664a", "#7c3f2a")),
    // The window: glass, frame, cross.
    paint(box(w.x0, w.x1, w.y0, w.y1, back + 0.002, back + 0.006), "#bfe0f7"),
    ...[[w.x0 - 0.01, w.x0 + 0.006, w.y0 - 0.01, w.y1 + 0.01], [w.x1 - 0.006, w.x1 + 0.01, w.y0 - 0.01, w.y1 + 0.01], [w.x0, w.x1, w.y0 - 0.01, w.y0 + 0.006], [w.x0, w.x1, w.y1 - 0.006, w.y1 + 0.01], [midX - 0.004, midX + 0.004, w.y0, w.y1], [w.x0, w.x1, midY - 0.004, midY + 0.004]].map(([a, b, c, d]) => paint(box(a, b, c, d, back + 0.01, back + 0.024), wood)),
    // A sofa under it.
    paint(box(-0.55, -0.36, 0.035, 0.085, -0.245, -0.12), sofa),
    paint(box(-0.55, -0.36, 0.085, 0.185, -0.245, -0.21), sofa),
    paint(box(-0.565, -0.54, 0.02, 0.125, -0.245, -0.115), sofa),
    paint(box(-0.37, -0.345, 0.02, 0.125, -0.245, -0.115), sofa),
    paint(box(-0.538, -0.457, 0.085, 0.102, -0.208, -0.12), soft),
    paint(box(-0.453, -0.372, 0.085, 0.102, -0.208, -0.12), soft),
  );
}

function floor(): BufferGeometry {
  return join(paint(box(-0.61, -0.015, 0, 0.02, -0.34, 0.2), "#c9a26d"), paint(box(-0.015, 0.612, 0, 0.02, -0.34, 0.2), "#cfdcea"));
}

/** The outdoor unit's casing, open at the front and the sides: base, back, frame, a shelf for the compressor, a post for the fan. */
function casing(): BufferGeometry {
  const steel = "#dfe5ee";
  const dark = "#8a96aa";
  const [x0, x1, z0, z1] = [0.065, 0.585, -0.255, 0.105];
  const [y0, y1] = [0.045, 0.675];
  const post = (x: number, z: number) => paint(box(x - 0.006, x + 0.006, y0, y1, z - 0.006, z + 0.006), steel);
  return join(
    paint(box(x0, x1, 0.03, y0, z0, z1), steel),
    ...[x0 + 0.05, x1 - 0.05].map((x) => paint(box(x - 0.02, x + 0.02, 0.02, 0.03, z0 + 0.02, z1 - 0.02), dark)),
    paint(box(x0, x1, y0, y1, z0, z0 + 0.008), steel),
    post(x0 + 0.006, z1 - 0.006),
    post(x1 - 0.006, z1 - 0.006),
    paint(box(x0, x1, y1, y1 + 0.012, z1 - 0.012, z1), steel),
    paint(box(x0, x0 + 0.012, y1, y1 + 0.012, z0, z1), steel),
    paint(box(x1 - 0.012, x1, y1, y1 + 0.012, z0, z1), steel),
    paint(box(x0, x1, y1, y1 + 0.012, z0, z0 + 0.012), steel),
    // The compressor stands on this shelf, screwed to the back of the casing.
    paint(box(UNIT - 0.09, UNIT + 0.09, TOP - 0.112, TOP - 0.1, z0 + 0.008, 0.03), dark),
    paint(box(UNIT - 0.09, UNIT - 0.078, TOP - 0.17, TOP - 0.112, z0 + 0.008, z0 + 0.1), dark),
    paint(box(UNIT + 0.078, UNIT + 0.09, TOP - 0.17, TOP - 0.112, z0 + 0.008, z0 + 0.1), dark),
    paint(box(FAN + 0.026, FAN + 0.04, y0, (TOP + LOW) / 2, Z - 0.012, Z + 0.012), dark),
  );
}

/** Thin metal plates behind the tubes: they give the coil its surface and leave the refrigerant in view. */
function fins(kind: "in" | "out"): BufferGeometry {
  const n = 13;
  const mid = (TOP + LOW) / 2;
  const tint = kind === "in" ? "#ef8a6f" : "#7fb0f5";
  return join(
    ...Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return paint(kind === "in" ? new BoxGeometry(0.0025, 0.46, 0.045).translate(IN[0] + 0.018 + (IN[1] - IN[0] - 0.036) * t, mid, Z - 0.0225) : new BoxGeometry(0.045, 0.46, 0.0025).translate(COIL - 0.0225, mid, -0.165 + 0.21 * t), tint);
    }),
  );
}

function fan(): BufferGeometry {
  // Drawn around its own axis (x), at the origin.
  const blades = Array.from({ length: 5 }, (_, i) => paint(new BoxGeometry(0.006, 0.1, 0.06).translate(0, 0.072, 0).rotateY(0.6).rotateX((i / 5) * Math.PI * 2), "#4b5a75"));
  const ring = new Shape();
  ring.absarc(0, 0, 0.15, 0, Math.PI * 2, false);
  const inner = new Shape();
  inner.absarc(0, 0, 0.138, 0, Math.PI * 2, true);
  ring.holes.push(inner);
  return join(...blades, paint(bar("x", 0.026, -0.022, 0.026, [0, 0]), "#334155"), paint(slabX(ring, -0.02, 0.02), "#94a3b8"));
}

const compressor = () => {
  const shell = turned([[0, -0.1], [0.05, -0.1], [0.078, -0.082], [0.082, -0.06], [0.082, 0.055], [0.07, 0.085], [0.04, 0.1], [0, 0.104]], 44);
  const band = turned([[0.083, -0.012], [0.0855, -0.01], [0.0855, 0.01], [0.083, 0.012]], 44);
  return join(paint(shell, "#f97316"), paint(band, "#9a3d05"));
};

const valve = () =>
  join(
    paint(new ConeGeometry(0.042, 0.055, 32).rotateZ(-Math.PI / 2).translate(-0.024, 0, 0), "#16a34a"),
    paint(new ConeGeometry(0.042, 0.055, 32).rotateZ(Math.PI / 2).translate(0.024, 0, 0), "#16a34a"),
    paint(bar("y", 0.007, 0, 0.06, [0, 0]), "#14532d"),
    paint(turned([[0, 0.058], [0.028, 0.058], [0.028, 0.07], [0, 0.07]], 24), "#14532d"),
  );

export const HEAT_PUMP_POSITIONS: Record<string, P3> = {
  ground: [0, 0.01, -0.07],
  house: [RIDGE_X, 0.47, -0.14],
  room: [RIDGE_X, 0.33, -0.135],
  case: [0.325, 0.35, -0.075],
  condenser: [(IN[0] + IN[1]) / 2, 0.345, Z],
  hotpipe: [-0.1, 0.345, Z],
  compressor: [UNIT, TOP, Z],
  valve: [UNIT, LOW, Z],
  evaporator: [COIL, 0.345, Z],
  coldpipe: [0.3, 0.345, Z],
  fan: [FAN, 0.345, Z],
};
const at = (id: string, g: BufferGeometry) => {
  const [x, y, z] = HEAT_PUMP_POSITIONS[id];
  return g.translate(-x, -y, -z);
};

export const heatPumpShapes: Record<string, () => BufferGeometry> = {
  ground: () => at("ground", floor()),
  house: () => at("house", house()),
  case: () => at("case", casing()),
  hotpipe: () => at("hotpipe", loop(HOT, (p) => shade("#f59e66", "#dc2626", (p.y - LOW) / (TOP - LOW)))),
  coldpipe: () => at("coldpipe", loop(COLD, (p) => shade("#1d4ed8", "#60a5fa", (p.y - LOW) / (TOP - LOW)))),
  condenser: () => at("condenser", fins("in")),
  evaporator: () => at("evaporator", fins("out")),
  fan,
  compressor,
  valve,
};
