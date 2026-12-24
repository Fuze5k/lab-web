// Heat pump: a cut-open house on the left, the outdoor unit on the right, one closed loop of refrigerant between them.
import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Shape, SphereGeometry, type Vector3 } from "three";
import { bar, join, type P3, paint, slabX, turned } from "./shapes";
import type { SceneModel } from "./types";

const Z = -0.06;
const TOP = 0.82;
const LOW = 0.22;

/** Warm side of the loop, in the order the refrigerant takes it. The scene file's flow uses the same points. */
export const HOT: P3[] = [[-0.07, TOP], [-0.5, TOP], [-0.5, 0.7], [-0.24, 0.7], [-0.24, 0.58], [-0.5, 0.58], [-0.5, 0.46], [-0.24, 0.46], [-0.24, 0.34], [-0.5, 0.34], [-0.5, LOW], [-0.05, LOW]].map(([x, y]) => [x, y, Z]);
export const COLD: P3[] = [[0.05, LOW, Z], [0.3, LOW, Z], [0.3, LOW, 0.07], [0.3, 0.34, 0.07], [0.3, 0.34, -0.19], [0.3, 0.46, -0.19], [0.3, 0.46, 0.07], [0.3, 0.58, 0.07], [0.3, 0.58, -0.19], [0.3, 0.7, -0.19], [0.3, 0.7, 0.07], [0.3, TOP, 0.07], [0.3, TOP, Z], [0.07, TOP, Z]];

const blend = (a: string, b: string, t: number) => `#${new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t))).getHexString()}`;

/** Straight runs with round corners. */
function loop(points: P3[], tint: (p: Vector3) => string): BufferGeometry {
  const r = 0.011;
  const pieces: BufferGeometry[] = [];
  points.forEach((p, i) => {
    pieces.push(new SphereGeometry(r, 14, 10).translate(...p));
    if (!i) return;
    const q = points[i - 1];
    const axis = p[0] !== q[0] ? 0 : p[1] !== q[1] ? 1 : 2;
    const g = new CylinderGeometry(r, r, Math.abs(p[axis] - q[axis]), 14);
    if (axis === 0) g.rotateZ(Math.PI / 2);
    if (axis === 2) g.rotateX(Math.PI / 2);
    pieces.push(g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2));
  });
  return paint(join(...pieces), tint);
}

function house(): BufferGeometry {
  const wall = "#efe3d0";
  const cut = "#b08d5b";
  const face = (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.001 ? cut : wall);
  // Side walls rise to the ridge, so the roof rests on them.
  const side = new Shape();
  side.moveTo(0, 0.02);
  side.lineTo(0.28, 0.02);
  side.lineTo(0.28, 0.896);
  side.lineTo(0, 1.08);
  side.closePath();
  const roof = new Shape();
  roof.moveTo(0, 1.08);
  roof.lineTo(0.32, 0.87);
  roof.lineTo(0.32, 0.895);
  roof.lineTo(0, 1.1);
  roof.closePath();
  return join(
    paint(new BoxGeometry(0.45, 0.88, 0.018).translate(-0.365, 0.46, -0.271), wall),
    paint(slabX(side, -0.59, -0.572), face),
    paint(slabX(side, -0.158, -0.14), face),
    paint(slabX(roof, -0.6, -0.13), (p, n) => (n.z > 0.9 && Math.abs(p.z) < 0.001 ? "#7c3f2a" : "#c2664a")),
  );
}

function floor(): BufferGeometry {
  return join(paint(new BoxGeometry(0.47, 0.02, 0.56).translate(-0.365, 0.01, Z), "#c9a26d"), paint(new BoxGeometry(0.73, 0.02, 0.56).translate(0.235, 0.01, Z), "#cfdcea"));
}

/** Thin metal plates behind the tubes: they give the coil its surface and leave the refrigerant in view. */
function fins(kind: "in" | "out"): BufferGeometry {
  const n = 13;
  const tint = kind === "in" ? "#ef8a6f" : "#7fb0f5";
  return join(
    ...Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return paint(kind === "in" ? new BoxGeometry(0.0025, 0.68, 0.045).translate(-0.47 + 0.2 * t, 0.52, Z - 0.0225) : new BoxGeometry(0.045, 0.68, 0.0025).translate(0.2775, 0.52, -0.165 + 0.21 * t), tint);
    }),
  );
}

function fan(): BufferGeometry {
  // Drawn around its own axis (x), at the origin.
  const blades = Array.from({ length: 5 }, (_, i) =>
    paint(new BoxGeometry(0.006, 0.115, 0.066).translate(0, 0.082, 0).rotateY(0.6).rotateX((i / 5) * Math.PI * 2), "#4b5a75"),
  );
  const ring = new Shape();
  ring.absarc(0, 0, 0.168, 0, Math.PI * 2, false);
  const hole = new Shape();
  hole.absarc(0, 0, 0.155, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  return join(...blades, paint(bar("x", 0.03, -0.022, 0.022, [0, 0]), "#334155"), paint(slabX(ring, -0.02, 0.02), "#94a3b8"));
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
  ground: [0, 0.01, Z],
  house: [-0.365, 0.55, -0.14],
  room: [-0.365, 0.46, -0.13],
  condenser: [-0.37, 0.52, Z],
  hotpipe: [-0.285, 0.52, Z],
  compressor: [0, TOP, Z],
  valve: [0, LOW, Z],
  evaporator: [0.3, 0.52, Z],
  coldpipe: [0.185, 0.52, Z],
  fan: [0.43, 0.52, Z],
};
const at = (id: string, g: BufferGeometry) => {
  const [x, y, z] = HEAT_PUMP_POSITIONS[id];
  return g.translate(-x, -y, -z);
};

export const heatPump: SceneModel = {
  view: { az: 27, el: 14 },
  shapes: {
    ground: () => at("ground", floor()),
    house: () => at("house", house()),
    hotpipe: () => at("hotpipe", loop(HOT, (p) => blend("#f59e66", "#dc2626", (p.y - LOW) / (TOP - LOW)))),
    coldpipe: () => at("coldpipe", loop(COLD, (p) => blend("#1d4ed8", "#60a5fa", (p.y - LOW) / (TOP - LOW)))),
    condenser: () => at("condenser", fins("in")),
    evaporator: () => at("evaporator", fins("out")),
    fan,
    compressor,
    valve,
  },
  finish: {
    house: { roughness: 0.85, fade: 0.55 },
    ground: { roughness: 0.9, fade: 0.55 },
    condenser: { metalness: 0.35, roughness: 0.4 },
    evaporator: { metalness: 0.35, roughness: 0.4 },
    hotpipe: { metalness: 0.4, roughness: 0.3, edges: false },
    coldpipe: { metalness: 0.4, roughness: 0.3, edges: false },
    compressor: { metalness: 0.25, roughness: 0.35 },
    fan: { metalness: 0.2, roughness: 0.4 },
  },
};
