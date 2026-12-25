// The engine's moving part: every position comes from pose(crank angle) in engine-math.ts. Its shapes are in engine-shapes.ts.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import { WHOLE } from "../core/steps";
import { advance, CYCLE, ENGINE as E, type EnginePose, PACE, pose, puff, SHOWN, smooth, SPRING, strokeShownAt, type StrokeIndex, wrap } from "./engine-math";
import type { P3, Rig, SceneModel, Timeline } from "./types";

const PORT_Y = E.portY;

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
/** Between blue and orange the gas passes through a pale flame, not through violet. */
const FLAME = new Color("#ffe9a3");
const FIRE = new Color("#ff5a00");
const BURNT = new Color("#8a7b72");
const FRESH_DOT = new Color("#0369c9");
const EMBER = new Color("#fff1c2");
const SOOT = new Color("#5f534c");
const ARROWS = ["#0284c7", "#4f46e5", "#ea580c", "#78716c"].map((x) => new Color(x));

export function statusLine(deg: number): string {
  const p = pose(deg);
  const valves = p.intakeLift > 0 ? "intake valve open" : p.exhaustLift > 0 ? "exhaust valve open" : p.spark > 0 ? "both valves shut, spark" : "both valves shut";
  return `Turn ${p.deg < 360 ? 1 : 2} of 2 · ${valves}`;
}

/** A step that follows the stroke before it runs on from there; from further away the picture changes over instead. */
const RUN_ON = 200;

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
  const ray = new BoxGeometry(0.1, 0.0035, 0.0035);
  const rayLook = basic("#ffcf33");
  const rays = [0, 1, 2, 3].map((k) => {
    const r = new Mesh(ray, rayLook);
    r.rotation.z = (k * Math.PI) / 4;
    return r;
  });
  for (const m of [core, halo, ...rays]) m.renderOrder = 5;
  flash.add(halo, ...rays, core);
  flash.position.set(0, 0.757, 0.012);

  // An arrow beside the cylinder: which way the piston is going.
  const flat = new BufferGeometry();
  flat.setAttribute("position", new BufferAttribute(new Float32Array([0, 0.075, 0, -0.045, 0.02, 0, 0.045, 0.02, 0, -0.018, 0.02, 0, -0.018, -0.075, 0, 0.018, -0.075, 0, 0.018, 0.02, 0]), 3));
  flat.setIndex([0, 1, 2, 3, 4, 5, 3, 5, 6]);
  const arrow = new Mesh(flat, new MeshBasicMaterial({ color: "#ea580c", side: DoubleSide, toneMapped: false }));
  extras.add(swarm, flash, arrow);

  let deg = 0;
  let focus: StrokeIndex | null = 0;
  let rate = 1;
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
    c.copy(FRESH).lerp(SQUEEZED, squeeze).lerp(FLAME, smooth(0, 0.18, p.burned)).lerp(FIRE, smooth(0.18, 0.75, p.burned)).lerp(BURNT, p.deg > SHOWN[2][0] ? cooled : 0);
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
    status: () => statusLine(deg),
    resting: () => false,
    // The last step is about all four strokes, as is the whole engine before the first, so they fit every place on the bar.
    stepAt: (position, step) => (step === 4 || step === WHOLE ? step : strokeShownAt(Math.min(CYCLE - 0.1, position * CYCLE))),
  };

  place();
  const machine: Rig = {
    driven: new Set(moving),
    timeline,
    setStep(step, arrival) {
      focus = step >= 0 && step < 4 ? (step as StrokeIndex) : null;
      rate = step === WHOLE ? PACE.steady / PACE.lively : 1;
      hold = 0;
      // Turned here by hand: the text follows, the crank stays where the visitor put it.
      if (arrival === "hand") return;
      playing = arrival !== "still";
      if (arrival === "still") deg = TELLING[step] ?? TELLING[4];
      else if (focus === null) deg = arrival === "jump" || deg > CYCLE - 1 ? 0 : deg;
      else {
        const [from, to] = SHOWN[focus];
        if (arrival === "jump") deg = from;
        else if (!(deg >= from && deg < to - 1) && wrap(from - deg) > RUN_ON) {
          machine.onCut?.();
          deg = from;
        }
      }
      place();
    },
    update(dt) {
      if (!playing || dt <= 0) return;
      const next = advance(deg, dt * rate, focus, hold);
      if (next.ended && focus !== null) machine.onCut?.();
      deg = next.deg;
      hold = next.paused;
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
      for (const mesh of [core, halo, rays[0], arrow]) {
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose();
      }
    },
  };
  return machine;
}

export const engine: SceneModel = {
  view: { az: 20, el: 9 },
  finish: {
    block: { metalness: 0.35, roughness: 0.5, fade: 0.45, glassFrom: 66 },
    head: { metalness: 0.35, roughness: 0.5, fade: 0.45, glassFrom: 66 },
    // Their shadows lie on the floor away from the pipes and look like sticks.
    intake_port: { shadow: false },
    exhaust_port: { shadow: false },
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
