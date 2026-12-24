// A one-cylinder petrol engine, cut open down the middle: everything in front of the plane z = 0 is removed, except the
// moving parts. Every position comes from pose(crank angle) in engine-math.ts.
import { BoxGeometry, type BufferGeometry, Color, ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Shape, SphereGeometry, Vector3 } from "three";
import { advance, CAM_Y, camRadius, ENGINE as E, type EnginePose, FULLY_OPEN, pose, puff, SHOWN, smooth, type StrokeIndex, wrap } from "./engine-math";
import { about, bar, coil, hole, join, type P3, paint, slabX, slabY, slabZ, turned, wrapCircles } from "./shapes";
import type { Rig, SceneModel, Timeline } from "./types";

const METAL = "#aeb8c9";
const CUT = "#53627f";
const DARK = "#3d4960";
const INTAKE = "#0ea5e9";
const EXHAUST = "#ef4444";
const RETAINER = "#334155";

/** Faces of the cut plane get their own colour, as in a section drawing. */
const section = (body: string, cut = CUT) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.002 ? cut : body);

const HEAD_TOP = 0.915;
const BACK = -0.17;
const PORT_Y = 0.855;
const PULLEY_Z: [number, number] = [-0.232, -0.2];
const REST = { valve: 0.874, spring: 0.944 } as const;
const SPRING = { base: HEAD_TOP, rest: E.stemTop - 0.012 - HEAD_TOP } as const;

// ---------- still parts ----------

function block(): BufferGeometry {
  const wall = new Shape();
  wall.moveTo(-0.2, 0);
  wall.lineTo(-E.bore, 0);
  wall.absarc(0, 0, E.bore, Math.PI, 0, true);
  wall.lineTo(0.2, 0);
  wall.lineTo(0.2, -BACK);
  wall.lineTo(-0.2, -BACK);
  wall.closePath();
  const cylinder = slabY(wall, 0.36, E.roof);

  const cavity = 0.182;
  const casing = new Shape();
  const lip = Math.asin((0.36 - E.crankY) / cavity);
  casing.moveTo(-0.24, 0.36);
  casing.lineTo(-0.24, 0.03);
  casing.quadraticCurveTo(-0.24, 0, -0.21, 0);
  casing.lineTo(0.21, 0);
  casing.quadraticCurveTo(0.24, 0, 0.24, 0.03);
  casing.lineTo(0.24, 0.36);
  casing.lineTo(cavity * Math.cos(lip), 0.36);
  casing.absarc(0, E.crankY, cavity, lip, Math.PI - lip, true);
  casing.closePath();
  const plate = new BoxGeometry(0.48, 0.36, 0.02).translate(0, 0.18, BACK + 0.01);
  return join(paint(cylinder, section(METAL)), paint(slabZ(casing, BACK + 0.02, 0), section(METAL)), paint(plate, "#97a3b8"));
}

/** The passage in the head from the valve seat (at the bottom) round to the side. `s` = -1 left, +1 right. */
function passage(s: -1 | 1): Shape {
  const p = new Shape();
  p.moveTo(s * 0.11, E.roof);
  p.lineTo(s * 0.11, 0.802);
  p.quadraticCurveTo(s * 0.112, 0.825, s * 0.14, 0.825);
  p.lineTo(s * 0.2, 0.825);
  p.lineTo(s * 0.2, 0.885);
  p.lineTo(s * 0.1, 0.885);
  p.quadraticCurveTo(s * 0.03, 0.882, s * 0.03, 0.82);
  p.lineTo(s * 0.03, E.roof);
  p.closePath();
  return p;
}

function head(): BufferGeometry {
  const corner = (s: -1 | 1) => {
    const p = new Shape();
    p.moveTo(s * 0.2, E.roof);
    p.lineTo(s * 0.11, E.roof);
    p.lineTo(s * 0.11, 0.802);
    p.quadraticCurveTo(s * 0.112, 0.825, s * 0.14, 0.825);
    p.lineTo(s * 0.2, 0.825);
    p.closePath();
    return p;
  };
  const middle = new Shape();
  middle.moveTo(-0.2, HEAD_TOP);
  middle.lineTo(-0.2, 0.885);
  middle.lineTo(-0.1, 0.885);
  middle.quadraticCurveTo(-0.03, 0.882, -0.03, 0.82);
  middle.lineTo(-0.03, E.roof);
  middle.lineTo(0.03, E.roof);
  middle.lineTo(0.03, 0.82);
  middle.quadraticCurveTo(0.03, 0.882, 0.1, 0.885);
  middle.lineTo(0.2, 0.885);
  middle.lineTo(0.2, HEAD_TOP);
  middle.closePath();
  const front = -0.05;
  const body = "#8593ab";
  const posts = [-E.valveX, E.valveX].map((x) => paint(new BoxGeometry(0.05, CAM_Y - HEAD_TOP + 0.012, 0.022).translate(x, (CAM_Y + HEAD_TOP + 0.012) / 2, -0.095), body));
  return join(
    ...[corner(-1), corner(1), middle].map((s) => paint(slabZ(s, front, 0), section(body))),
    paint(new BoxGeometry(0.4, HEAD_TOP - E.roof, front - BACK).translate(0, (HEAD_TOP + E.roof) / 2, (front + BACK) / 2), body),
    ...posts,
  );
}

function port(s: -1 | 1, tint: string): BufferGeometry {
  // Half a pipe, open towards the viewer, then the lining of the passage inside the head.
  const wall = new Shape();
  wall.absarc(0, PORT_Y, 0.04, -Math.PI / 2, Math.PI / 2, false);
  wall.absarc(0, PORT_Y, 0.031, Math.PI / 2, -Math.PI / 2, true);
  wall.closePath();
  const flange = new Shape();
  flange.moveTo(0, 0.8);
  flange.lineTo(0.055, 0.8);
  flange.lineTo(0.055, 0.91);
  flange.lineTo(0, 0.91);
  flange.lineTo(0, 0.886);
  flange.absarc(0, PORT_Y, 0.031, Math.PI / 2, -Math.PI / 2, true);
  flange.closePath();
  const run = (shape: Shape, a: number, b: number) => (s < 0 ? slabX(shape, -b, -a) : slabX(shape, a, b));
  return join(
    paint(run(wall, 0.2, 0.44), section(tint, DARK)),
    paint(run(flange, 0.2, 0.212), section(tint, DARK)),
    paint(slabZ(passage(s), -0.05, -0.046), tint),
  );
}

function plug(): BufferGeometry {
  const strap = new Shape();
  strap.moveTo(0.013, 0.775);
  strap.lineTo(0.013, 0.752);
  strap.lineTo(-0.003, 0.752);
  strap.lineTo(-0.003, 0.7555);
  strap.lineTo(0.0095, 0.7555);
  strap.lineTo(0.0095, 0.775);
  strap.closePath();
  return join(
    paint(turned([[0, 0.772], [0.0135, 0.772], [0.0135, HEAD_TOP]]), "#8c97a9"),
    paint(turned([[0, HEAD_TOP - 0.002], [0.021, HEAD_TOP - 0.002], [0.021, 0.944], [0.012, 0.947]], 6), "#64748b"),
    paint(turned([[0.0115, 0.944], [0.0115, 0.985], [0.009, 0.99], [0.009, 1.0], [0.0115, 1.004], [0.008, 1.04], [0, 1.04]]), "#f8fafc"),
    paint(turned([[0.005, 1.038], [0.005, 1.062], [0, 1.063]]), "#475569"),
    paint(turned([[0, 0.7605], [0.0035, 0.7605], [0.0035, 0.775]]), "#475569"),
    paint(slabZ(strap, -0.004, 0.004), "#475569"),
  );
}

function belt(): BufferGeometry {
  const wheels = (extra: number) => [
    { x: 0, y: E.crankY, r: 0.03 + extra },
    { x: -E.valveX, y: CAM_Y, r: 0.06 + extra },
    { x: E.valveX, y: CAM_Y, r: 0.06 + extra },
  ];
  const band = new Shape(wrapCircles(wheels(0.007)));
  band.holes.push(new Shape(wrapCircles(wheels(0.0005))));
  return slabZ(band, PULLEY_Z[0] + 0.004, PULLEY_Z[1] - 0.004);
}

// ---------- moving parts ----------

function pulley(x: number, y: number, r: number): BufferGeometry {
  const disc = new Shape();
  disc.absarc(x, y, r, 0, Math.PI * 2, false);
  const n = r > 0.04 ? 5 : 3;
  for (let i = 0; i < n; i++) disc.holes.push(hole(x + r * 0.6 * Math.cos((i / n) * 2 * Math.PI), y + r * 0.6 * Math.sin((i / n) * 2 * Math.PI), r * 0.22));
  return slabZ(disc, ...PULLEY_Z, r > 0.04 ? 16 : 12);
}

function piston(): BufferGeometry {
  const y = pose(0).pistonY;
  const half = (outer: number, inner: number) => {
    const s = new Shape();
    s.moveTo(outer, 0);
    s.absarc(0, 0, outer, 0, Math.PI, false);
    if (inner > 0) {
      s.lineTo(-inner, 0);
      s.absarc(0, 0, inner, Math.PI, 0, true);
    }
    s.closePath();
    return s;
  };
  const r = E.bore - 0.0025;
  const face = section("#e8ecf3", "#8b98ae");
  return join(
    paint(slabY(half(r, 0), y + 0.022, y + E.crown), face),
    paint(slabY(half(r, r - 0.02), y - E.skirt, y + 0.022), face),
    ...[0.047, 0.036].map((d) => paint(slabY(half(E.bore - 0.0005, r - 0.008), y + d - 0.0025, y + d + 0.0025), DARK)),
    // The pin the rod hangs on; it runs through the wall of the piston.
    paint(bar("z", 0.0168, -r + 0.012, 0.026, [0, y]), "#475569"),
  );
}

function rod(): BufferGeometry {
  const { pin, pistonY } = pose(0);
  const big = 0.052;
  const small = 0.036;
  const s = new Shape();
  const y0 = pin[1];
  const y1 = pistonY;
  // Round the big eye, up one side of the shank, round the small eye, down the other side.
  s.absarc(0, y0, big, Math.PI / 2 + 0.52, Math.PI / 2 - 0.52, false);
  s.lineTo(0.0165, y1 - 0.05);
  s.absarc(0, y1, small, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6, false);
  s.lineTo(-0.0165, y1 - 0.05);
  s.closePath();
  s.holes.push(hole(0, y0, 0.029), hole(0, y1, 0.0172));
  const groove = new Shape();
  groove.moveTo(-0.0125, y0 + 0.075);
  groove.lineTo(0.0125, y0 + 0.075);
  groove.lineTo(0.0075, y1 - 0.055);
  groove.lineTo(-0.0075, y1 - 0.055);
  groove.closePath();
  return join(paint(slabZ(s, -0.018, 0.018), "#f5b83d"), paint(slabZ(groove, 0.018, 0.0186), "#c98a12"));
}

function crank(): BufferGeometry {
  const y = E.crankY;
  const t = E.throw;
  const web = new Shape();
  const from = -Math.PI * 0.86;
  const to = -Math.PI * 0.14;
  web.moveTo(0.16 * Math.cos(from), y + 0.16 * Math.sin(from));
  web.absarc(0, y, 0.16, from, to, false);
  web.lineTo(0.047, y + t);
  web.absarc(0, y + t, 0.047, 0, Math.PI, false);
  web.closePath();
  return join(
    paint(slabZ(web, -0.064, -0.026), "#5b6b86"),
    paint(bar("z", 0.028, -0.03, 0.03, [0, y + t]), "#334155"),
    paint(bar("z", 0.034, 0.024, 0.031, [0, y + t]), "#1e293b"),
    paint(bar("z", 0.036, BACK, -0.06, [0, y]), "#475569"),
    paint(bar("z", 0.013, PULLEY_Z[0], BACK, [0, y]), "#475569"),
    paint(bar("z", 0.046, -0.026, -0.018, [0, y]), "#334155"),
    paint(pulley(0, y, 0.03), DARK),
  );
}

function valve(s: -1 | 1, tint: string): BufferGeometry {
  const top = E.stemTop;
  const profile: [number, number][] = [
    [0, 0.763], [E.valveHead, 0.763], [E.valveHead, 0.768], [0.03, 0.776], [0.013, 0.789], [0.0075, 0.812], [0.0075, top], [0, top],
  ];
  const x = s * E.valveX;
  return join(
    paint(turned(profile), tint).translate(x, 0, 0),
    paint(turned([[0.0075, top - 0.012], [0.018, top - 0.012], [0.018, top - 0.006], [0.0075, top - 0.004]]), RETAINER).translate(x, 0, 0),
  );
}

function cam(s: -1 | 1, open: number, tint: string): BufferGeometry {
  const x = s * E.valveX;
  const nose = -90 + open / 2;
  const lobe = new Shape();
  for (let i = 0; i < 90; i++) {
    const a = i * 4;
    const r = camRadius(a - nose);
    const px = x + r * Math.cos((a * Math.PI) / 180);
    const py = CAM_Y + r * Math.sin((a * Math.PI) / 180);
    if (i === 0) lobe.moveTo(px, py);
    else lobe.lineTo(px, py);
  }
  lobe.closePath();
  return join(paint(slabZ(lobe, -0.014, 0.014), tint), paint(bar("z", 0.011, PULLEY_Z[0], 0.024, [x, CAM_Y]), "#475569"), paint(pulley(x, CAM_Y, 0.06), DARK));
}

/** One unit tall; the rig stretches it from the piston to the roof. */
function gas(): BufferGeometry {
  const s = new Shape();
  s.absarc(0, 0, E.bore - 0.001, 0, Math.PI, false);
  s.closePath();
  return slabY(s, 0, 1);
}

// ---------- gas dots ----------

const DOTS = 54;
interface Dot {
  x: number;
  z: number;
  /** Height as a share of the space between piston and roof. */
  u: number;
  order: number;
  side: -1 | 1;
}
/** Repeatable scatter: random places, but never two dots on top of each other. */
const dots: Dot[] = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: Dot[] = [];
  for (let tries = 0; out.length < DOTS && tries < 20000; tries++) {
    const a = Math.PI * random();
    const r = (E.bore - 0.016) * Math.sqrt(random());
    const d = { x: r * Math.cos(a), z: -0.004 - r * Math.sin(a) * 0.9, u: 0.05 + 0.9 * random() };
    if (out.some((o) => Math.hypot(o.x - d.x, (o.z - d.z) * 0.6, (o.u - d.u) * 0.24) < 0.026)) continue;
    out.push({ ...d, order: out.length / (DOTS - 1), side: out.length % 2 ? 1 : -1 });
  }
  return out;
})();

/** The way from the end of the pipe, round the valve's head, into the cylinder. `s` = -1 intake, +1 exhaust. */
const gate = (s: -1 | 1, side: -1 | 1): P3[] => [
  [s * 0.44, PORT_Y, -0.006],
  [s * 0.2, PORT_Y, -0.006],
  [s * 0.105, 0.85, -0.008],
  [s * E.valveX + side * 0.022, 0.8, -0.01],
  [s * E.valveX + side * 0.05, 0.757, -0.012],
];
const lengths = (pts: P3[]) => pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]));
function along(pts: P3[], t: number, out: Vector3): Vector3 {
  const len = lengths(pts);
  let left = Math.min(1, Math.max(0, t)) * len.reduce((a, b) => a + b, 0);
  for (let i = 0; i < len.length; i++) {
    if (left <= len[i] || i === len.length - 1) {
      const f = len[i] ? Math.min(1, left / len[i]) : 0;
      return out.set(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f);
    }
    left -= len[i];
  }
  return out;
}

/** Where a dot is at a crank angle, and how big it is drawn (0 = not there). Exported for the tests. */
export function dotAt(i: number, deg: number, out = new Vector3(), p: EnginePose = pose(deg)): { at: Vector3; size: number; state: string } {
  const d = dots[i];
  const { state, t } = puff(d.order, deg);
  const margin = 0.009;
  const y = p.crownY + margin + d.u * Math.max(0, E.roof - p.crownY - 2 * margin);
  if (state === "outside" || state === "gone") return { at: out.set(d.x, y, d.z), size: 0, state };
  if (state === "inside") return { at: out.set(d.x, y, d.z), size: 1, state };
  const s = state === "entering" ? -1 : 1;
  // Travel time runs from the pipe to the dot's place inside; leaving is the same trip the other way.
  const inward = state === "entering" ? t : 1 - t;
  const way = gate(s, d.side);
  const gap = way[way.length - 1];
  way[way.length - 1] = [gap[0], Math.max(gap[1], p.crownY + margin), gap[2]];
  way.push([d.x, y, d.z]);
  return { at: along(way, inward, out), size: Math.min(1, inward * 8), state };
}

// ---------- rig ----------

const STROKES: Timeline["segments"] = [
  { label: "Intake", mark: "↓", color: "#0284c7", span: 0.25 },
  { label: "Compression", mark: "↑", color: "#4f46e5", span: 0.25 },
  { label: "Power", mark: "↓", color: "#ea580c", span: 0.25 },
  { label: "Exhaust", mark: "↑", color: "#78716c", span: 0.25 },
];
/** The instant that tells each step best in a still picture. */
const TELLING = [112, 305, 408, 625, 420];

const FRESH = new Color("#38a9ef");
const SQUEEZED = new Color("#3b5bff");
const FIRE = new Color("#ff5a00");
const BURNT = new Color("#8a7b72");
const FRESH_DOT = new Color("#0369c9");
const EMBER = new Color("#fff1c2");
const SOOT = new Color("#5f534c");
const ARROWS = ["#0284c7", "#4f46e5", "#ea580c", "#78716c"].map((x) => new Color(x));

export function statusLine(deg: number, evenly: boolean): string {
  const p = pose(deg);
  const turn = p.deg < 360 ? 1 : 2;
  const valves = p.intakeLift > 0 ? "intake valve open" : p.exhaustLift > 0 ? "exhaust valve open" : p.spark > 0 ? "both valves shut, spark" : "both valves shut";
  return `${evenly ? `Turn ${turn} of 2` : `Crank at ${Math.round(p.deg)}°`} · ${valves}`;
}

function rig(parts: Map<string, Mesh>, extras: Group): Rig {
  const get = (id: string) => parts.get(id)!;
  const moving = ["piston", "rod", "crank", "valve_in", "valve_ex", "spring_in", "spring_ex", "cam_in", "cam_ex", "gas"];
  const home = new Map(moving.map((id) => [id, get(id).position.clone()]));
  const basic = (color: string | number, opacity = 1) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });

  // Drawn after the tinted gas, so the dots stay crisp.
  const swarm = new InstancedMesh(new SphereGeometry(0.0088, 12, 8), basic(0xffffff, 0.999), DOTS);
  swarm.frustumCulled = false;
  swarm.renderOrder = 3;
  const flash = new Group();
  const core = new Mesh(new IcosahedronGeometry(0.011, 0), basic("#ffffff"));
  const halo = new Mesh(new SphereGeometry(0.03, 20, 14), basic("#ffd54a", 0.55));
  const rays = new Mesh(join(...[0, 1, 2, 3].map((k) => new BoxGeometry(0.1, 0.0035, 0.0035).rotateZ((k * Math.PI) / 4))), basic("#ffcf33"));
  for (const m of [core, halo, rays]) m.renderOrder = 5;
  flash.add(halo, rays, core);
  flash.position.set(0, 0.757, 0.012);

  // An arrow beside the cylinder: which way the piston is going.
  const arrowShape = new Shape();
  for (const [i, [x, y]] of [[0, 0.075], [0.045, 0.02], [0.018, 0.02], [0.018, -0.075], [-0.018, -0.075], [-0.018, 0.02], [-0.045, 0.02]].entries()) i ? arrowShape.lineTo(x, y) : arrowShape.moveTo(x, y);
  arrowShape.closePath();
  const arrow = new Mesh(new ExtrudeGeometry(arrowShape, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007), basic("#ea580c"));
  extras.add(swarm, flash, arrow);

  let deg = 0;
  let focus: StrokeIndex | null = 0;
  let hold = 0;
  let playing = true;
  const m = new Matrix4();
  const v = new Vector3();
  const c = new Color();
  const spark = new Vector3(0, 0.757, 0);

  function place() {
    const p = pose(deg);
    get("piston").position.y = p.pistonY;
    const rodMesh = get("rod");
    rodMesh.position.set(p.pin[0] / 2, (p.pin[1] + p.pistonY) / 2, 0);
    rodMesh.rotation.z = p.rodTilt;
    get("crank").rotation.z = p.crankTurn;
    for (const [side, lift] of [["in", p.intakeLift], ["ex", p.exhaustLift]] as const) {
      get(`valve_${side}`).position.y = home.get(`valve_${side}`)!.y - lift;
      const spring = get(`spring_${side}`);
      spring.scale.y = (SPRING.rest - lift) / SPRING.rest;
      spring.position.y = SPRING.base + (SPRING.rest - lift) / 2;
      get(`cam_${side}`).rotation.z = p.camTurn;
    }

    // The charge: fresh and blue, denser as it is squeezed, on fire, then grey.
    const g = get("gas") as Mesh<BufferGeometry, MeshStandardMaterial>;
    g.position.y = p.crownY + 0.0006;
    g.scale.y = E.roof - p.crownY - 0.001;
    const squeeze = p.stroke === 1 ? 1 - p.volume : p.stroke === 2 ? 1 : 0;
    const cooled = smooth(455, 600, p.deg);
    c.copy(FRESH).lerp(SQUEEZED, squeeze).lerp(FIRE, p.burned).lerp(BURNT, p.deg > SHOWN[2][0] ? cooled : 0);
    g.material.color.copy(c);
    g.userData.tint = c.clone();
    const fire = p.burned * (1 - cooled);
    g.userData.glow = 0.55 * fire;
    const filled = p.stroke === 0 ? smooth(0, 60, p.deg) : 1;
    g.userData.alpha = filled * (0.62 + 0.75 * squeeze * (1 - p.burned) + 1.1 * fire);

    const reach = p.burned * 0.34;
    for (let i = 0; i < DOTS; i++) {
      const { at, size, state } = dotAt(i, deg, v, p);
      m.makeScale(Math.max(size, 1e-4), Math.max(size, 1e-4), Math.max(size, 1e-4)).setPosition(at);
      swarm.setMatrixAt(i, m);
      const lit = p.deg > SHOWN[2][0] && (reach >= 0.33 || at.distanceTo(spark) < reach);
      if (state === "leaving" || state === "gone" || p.deg > 540) c.copy(SOOT);
      else if (lit) c.copy(EMBER).lerp(BURNT, cooled);
      else c.copy(FRESH_DOT);
      swarm.setColorAt(i, c);
    }
    swarm.instanceMatrix.needsUpdate = true;
    if (swarm.instanceColor) swarm.instanceColor.needsUpdate = true;

    flash.visible = p.spark > 0;
    flash.scale.setScalar(0.55 + 0.75 * p.spark);
    flash.rotation.z = p.deg * 0.13;

    arrow.position.set(0.268, p.pistonY, 0.01);
    arrow.rotation.z = p.direction < 0 ? Math.PI : 0;
    (arrow.material as MeshBasicMaterial).color.copy(ARROWS[p.stroke]);
  }

  const timeline: Timeline = {
    label: "Drag to turn the crank by hand",
    segments: STROKES,
    position: () => deg / 720,
    seek(position) {
      deg = Math.min(719.9, Math.max(0, position * 720));
      hold = 0;
      place();
    },
    playing: () => playing,
    setPlaying(on) {
      playing = on;
    },
    status: () => statusLine(deg, focus === null),
  };

  place();
  return {
    driven: new Set(moving),
    timeline,
    setStep(step, arrival) {
      focus = step < 4 ? (step as StrokeIndex) : null;
      hold = 0;
      if (arrival === "still") {
        deg = TELLING[step] ?? 0;
        playing = false;
      } else {
        if (arrival === "jump") deg = focus === null ? 0 : SHOWN[focus][0];
        playing = true;
      }
      place();
    },
    update(dt) {
      if (!playing || dt <= 0) return;
      ({ deg, paused: hold } = advance(deg, dt, focus, hold));
      place();
    },
    poses: 12,
    pose(i) {
      deg = wrap(i * 60);
      place();
    },
    dispose() {
      swarm.geometry.dispose();
      (swarm.material as MeshBasicMaterial).dispose();
      swarm.dispose();
      for (const mesh of [core, halo, rays, arrow]) {
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose();
      }
    },
  };
}

const VALVE: Record<"in" | "ex", P3> = { in: [-E.valveX, REST.valve, 0], ex: [E.valveX, REST.valve, 0] };
const start = pose(0);

/** Where each moving part's own origin sits; the scene file uses the same places (checked in tests/engine.test.ts). */
export const ORIGINS: Record<string, P3> = {
  valve_in: VALVE.in,
  valve_ex: VALVE.ex,
  spring_in: [-E.valveX, SPRING.base + SPRING.rest / 2, 0],
  spring_ex: [E.valveX, SPRING.base + SPRING.rest / 2, 0],
  cam_in: [-E.valveX, CAM_Y, 0],
  cam_ex: [E.valveX, CAM_Y, 0],
  crank: [0, E.crankY, 0],
  rod: [0, (start.pin[1] + start.pistonY) / 2, 0],
  piston: [0, start.pistonY, 0],
};

const still = (g: BufferGeometry, pos: P3) => about(pos, g);
export const POSITIONS: Record<string, P3> = {
  ...ORIGINS,
  block: [0, 0.385, -0.085],
  head: [0, 0.8425, -0.085],
  intake_port: [-0.32, PORT_Y, -0.02],
  exhaust_port: [0.32, PORT_Y, -0.02],
  spark: [0, 0.91, 0],
  belt: [0, 0.64, -0.216],
  gas: [0, 0.75, 0],
};

export const engine: SceneModel = {
  view: { az: 20, el: 9 },
  shapes: {
    block: () => still(block(), POSITIONS.block),
    head: () => still(head(), POSITIONS.head),
    intake_port: () => still(port(-1, INTAKE), POSITIONS.intake_port),
    exhaust_port: () => still(port(1, EXHAUST), POSITIONS.exhaust_port),
    spark: () => still(plug(), POSITIONS.spark),
    belt: () => still(belt(), POSITIONS.belt),
    gas,
    piston: () => still(piston(), ORIGINS.piston),
    rod: () => still(rod(), ORIGINS.rod),
    crank: () => still(crank(), ORIGINS.crank),
    valve_in: () => still(valve(-1, INTAKE), ORIGINS.valve_in),
    valve_ex: () => still(valve(1, EXHAUST), ORIGINS.valve_ex),
    spring_in: () => still(coil(-E.valveX, 0, SPRING.base, SPRING.base + SPRING.rest, 0.0155, 0.0021, 4.5), ORIGINS.spring_in),
    spring_ex: () => still(coil(E.valveX, 0, SPRING.base, SPRING.base + SPRING.rest, 0.0155, 0.0021, 4.5), ORIGINS.spring_ex),
    cam_in: () => still(cam(-1, FULLY_OPEN.intake, "#0b6fa4"), ORIGINS.cam_in),
    cam_ex: () => still(cam(1, FULLY_OPEN.exhaust, "#b4232a"), ORIGINS.cam_ex),
  },
  finish: {
    block: { metalness: 0.35, roughness: 0.5, fade: 0.45 },
    head: { metalness: 0.35, roughness: 0.5, fade: 0.45 },
    piston: { metalness: 0.45, roughness: 0.35 },
    rod: { metalness: 0.35, roughness: 0.4 },
    crank: { metalness: 0.5, roughness: 0.38 },
    valve_in: { metalness: 0.3, roughness: 0.35 },
    valve_ex: { metalness: 0.3, roughness: 0.35 },
    spring_in: { metalness: 0.5, roughness: 0.35, edges: false },
    spring_ex: { metalness: 0.5, roughness: 0.35, edges: false },
    belt: { roughness: 0.8 },
    gas: { roughness: 0.9 },
  },
  rig,
};

