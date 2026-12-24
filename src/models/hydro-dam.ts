// Hydroelectric dam, cut along the middle of its water passage (the plane z = 0).
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Shape, Vector3 } from "three";
import { bar, join, type P3, paint, pipe, slabZ, turned } from "./shapes";
import type { SceneModel } from "./types";

const BACK = -0.34;
const section = (body: string, cut: string) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.001 ? cut : body);
const outline = (pts: [number, number][]) => {
  const s = new Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};

export const PENSTOCK: P3[] = [[-0.125, 0.47, 0], [-0.065, 0.455, 0], [0.085, 0.155, 0], [0.2, 0.112, 0]];
const UNIT: [number, number] = [0.265, 0];

function rock(): BufferGeometry {
  const bed = outline([[-0.6, -0.04], [0.6, -0.04], [0.6, 0.02], [0.17, 0.02], [0.15, 0.0], [-0.12, 0.0], [-0.13, 0.06], [-0.6, 0.06]]);
  const skin = section("#b8a48b", "#7d6a55");
  return join(paint(slabZ(bed, BACK, 0), skin), paint(new BoxGeometry(0.235, 0.1, 0.15).translate(0.4825, 0.07, BACK + 0.075), "#9db27c"));
}

function dam(): BufferGeometry {
  const body = outline([[-0.12, 0.0], [0.17, 0.0], [0.155, 0.17], [-0.035, 0.6], [-0.035, 0.7], [-0.12, 0.7]]);
  return join(
    paint(slabZ(body, BACK, 0), section("#c3cad6", "#75829a")),
    paint(new BoxGeometry(0.012, 0.03, -BACK).translate(-0.114, 0.715, BACK / 2), "#94a3b8"),
    paint(new BoxGeometry(0.012, 0.03, -BACK).translate(-0.041, 0.715, BACK / 2), "#94a3b8"),
  );
}

/** The building over the machines: back wall, roof and floor; the front is cut away. */
function powerhouse(): BufferGeometry {
  const face = section("#d9dfe9", "#75829a");
  return join(
    paint(new BoxGeometry(0.23, 0.25, 0.012).translate(0.27, 0.3, -0.154), face),
    paint(new BoxGeometry(0.25, 0.018, 0.17).translate(0.27, 0.434, -0.085), face),
    paint(new BoxGeometry(0.012, 0.25, 0.16).translate(0.379, 0.3, -0.08), face),
    paint(new BoxGeometry(0.055, 0.018, 0.16).translate(0.1825, 0.181, -0.08), face),
    paint(new BoxGeometry(0.055, 0.018, 0.16).translate(0.3525, 0.181, -0.08), face),
  );
}

function turbine(): BufferGeometry {
  const blades = Array.from({ length: 9 }, (_, i) =>
    paint(new BoxGeometry(0.046, 0.05, 0.005).rotateX(0.65).translate(0.043, 0, 0).rotateY((i / 9) * Math.PI * 2), "#fb923c"),
  );
  return join(...blades, paint(turned([[0, -0.04], [0.012, -0.034], [0.022, -0.015], [0.024, 0.028], [0, 0.028]]), "#c2410c"), paint(turned([[0.022, 0.026], [0.068, 0.026], [0.068, 0.031], [0, 0.031]]), "#c2410c"));
}

function rotor(): BufferGeometry {
  // Magnets around a drum, north and south by turns.
  const n = 8;
  const magnets = Array.from({ length: n }, (_, i) => paint(new BoxGeometry(0.014, 0.1, 0.03).translate(0.05, 0, 0).rotateY((i / n) * Math.PI * 2), i % 2 ? "#facc15" : "#dc2626"));
  return join(...magnets, paint(new CylinderGeometry(0.046, 0.046, 0.1, 32), "#64748b"), paint(turned([[0, 0.05], [0.03, 0.05], [0.026, 0.062], [0, 0.062]]), "#475569"));
}

/** Copper coils in a ring around the magnets, front half cut away. */
function coils(): BufferGeometry {
  const n = 9;
  const out: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (Math.PI * (i + 0.5)) / n;
    out.push(paint(new BoxGeometry(0.018, 0.112, 0.021).translate(0.078, 0, 0).rotateY(-a), i % 2 ? "#c2703d" : "#d98a55"));
  }
  return join(...out);
}

function pylon(): BufferGeometry {
  const legs: BufferGeometry[] = [];
  const [x, z] = PYLON;
  const base = 0.12;
  const top = 0.66;
  const strut = (a: Vector3, b: Vector3, r: number) => {
    const d = b.clone().sub(a);
    const g = new CylinderGeometry(r, r, d.length(), 6);
    // Turn a bar standing along y to lie along the strut.
    const tilt = Math.acos(d.y / d.length());
    const turn = Math.atan2(d.x, d.z);
    return g.rotateX(tilt).rotateY(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const corner = (sx: number, sz: number, y: number) => {
    const w = 0.042 - 0.034 * ((y - base) / (top - base));
    return new Vector3(x + sx * w, y, z + sz * w);
  };
  const ring: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const levels = [0.12, 0.25, 0.37, 0.48, 0.58, 0.66];
  ring.forEach(([sx, sz], i) => {
    legs.push(strut(corner(sx, sz, base), corner(sx, sz, top), 0.0045));
    const [tx, tz] = ring[(i + 1) % 4];
    for (let k = 0; k < levels.length - 1; k++) legs.push(strut(corner(sx, sz, levels[k]), corner(tx, tz, levels[k + 1]), 0.0026));
  });
  for (const [y, half] of [[0.6, 0.085], [0.52, 0.1]]) legs.push(new BoxGeometry(0.012, 0.01, half * 2).translate(x, y, z));
  return join(...legs);
}
const PYLON: [number, number] = [0.5, -0.235];
/** Where the wires hang on the pylon. */
const ARM: P3 = [PYLON[0], 0.505, PYLON[1] + 0.095];

export const POWER: P3[] = [[0.265, 0.39, 0], [0.265, 0.455, -0.04], [0.31, 0.468, -0.075], [0.4, 0.468, -0.11], ARM, [0.595, 0.485, ARM[2]]];

function wires(): BufferGeometry {
  const run = (dz: number, dy: number): BufferGeometry[] => [
    pipe([[0.31, 0.455, -0.075 + dz * 0.3], [0.4, 0.466 + dy * 0.6, -0.11 + dz * 0.7], [ARM[0], ARM[1] + dy, ARM[2] + dz]], 0.0032, false, 6, 0.5),
    pipe([[ARM[0], ARM[1] + dy, ARM[2] + dz], [0.555, ARM[1] + dy - 0.014, ARM[2] + dz], [0.6, ARM[1] + dy - 0.02, ARM[2] + dz]], 0.0032, false, 6, 0.5),
  ];
  const cups = ([[0, 0], [-0.19, 0], [-0.015, 0.08], [-0.175, 0.08]] as const).map(([dz, dy]) => bar("y", 0.006, ARM[1] + dy - 0.002, ARM[1] + dy + 0.018, [ARM[0], ARM[2] + dz], 10));
  return join(...run(0, 0), ...run(-0.19, 0), ...run(-0.015, 0.08), ...run(-0.175, 0.08), ...cups);
}

function transformer(): BufferGeometry {
  const box = new BoxGeometry(0.075, 0.05, 0.06).translate(0.31, 0.468, -0.085);
  const ribs = Array.from({ length: 5 }, (_, i) => paint(new BoxGeometry(0.005, 0.036, 0.074).translate(0.282 + i * 0.014, 0.466, -0.085), "#7dd3c0"));
  return join(paint(box, "#0f766e"), ...ribs);
}

export const DAM_POSITIONS: Record<string, P3> = {
  rock: [0, 0.01, -0.17],
  reservoir: [-0.3595, 0.33, -0.17],
  dam: [0, 0.35, -0.17],
  penstock: [0.03, 0.29, 0],
  powerhouse: [0.27, 0.3, -0.08],
  turbine: [UNIT[0], 0.11, 0],
  shaft: [UNIT[0], 0.195, 0],
  generator: [UNIT[0], 0.31, 0],
  coils: [UNIT[0], 0.31, 0],
  tailwater: [0.386, 0.055, -0.095],
  transformer: [0.31, 0.468, -0.085],
  pylon: [PYLON[0], 0.39, PYLON[1]],
  lines: [0.45, 0.52, -0.2],
};
const at = (id: string, g: BufferGeometry) => {
  const [x, y, z] = DAM_POSITIONS[id];
  return g.translate(-x, -y, -z);
};

export const hydroDam: SceneModel = {
  view: { az: 24, el: 15 },
  shapes: {
    rock: () => at("rock", rock()),
    dam: () => at("dam", dam()),
    penstock: () => at("penstock", pipe(PENSTOCK, 0.03, false, 24, 0.5)),
    powerhouse: () => at("powerhouse", powerhouse()),
    turbine,
    generator: rotor,
    coils,
    transformer: () => at("transformer", transformer()),
    pylon: () => at("pylon", pylon()),
    lines: () => at("lines", wires()),
  },
  finish: {
    rock: { roughness: 0.95, fade: 0.5 },
    dam: { roughness: 0.85, fade: 0.55 },
    powerhouse: { roughness: 0.8, fade: 0.6 },
    reservoir: { roughness: 0.15, fade: 0.55 },
    tailwater: { roughness: 0.15, fade: 0.55 },
    penstock: { edges: false, roughness: 0.25, fade: 0.55 },
    turbine: { metalness: 0.4, roughness: 0.35 },
    shaft: { metalness: 0.6, roughness: 0.3 },
    generator: { metalness: 0.3, roughness: 0.4 },
    lines: { edges: false },
    coils: { metalness: 0.5, roughness: 0.4 },
  },
};
