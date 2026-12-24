// A pin tumbler lock, housing cut open along the middle so the pin channels show. Positions come from lock-math.ts.
import { BoxGeometry, type BufferGeometry, type Mesh, Shape, type Vector3 } from "three";
import { keyHeight, keyPinLength, LOCK as L, lockAt, type LockPose, STAGES } from "./lock-math";
import { about, bar, coil, hole, join, type P3, paint, slabX, slabY, slabZ, turned } from "./shapes";
import type { Rig, SceneModel, Timeline } from "./types";

const CUT = "#53627f";
const section = (body: string, cut = CUT) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.002 ? cut : body);
const X0 = 0.065;
const X1 = 0.55;
const CHANNEL = 0.0185;
const SPRING0 = 0.1;

function housing(): BufferGeometry {
  const body = "#aeb8c9";
  const ring = new Shape();
  const inner = L.plugR + 0.002;
  const outer = 0.226;
  const open = Math.asin(0.04 / inner);
  ring.absarc(0, L.axisY, outer, -Math.PI / 2, Math.PI / 2 - Math.asin(0.04 / outer), false);
  ring.absarc(0, L.axisY, inner, Math.PI / 2 - open, -Math.PI / 2, true);
  ring.closePath();
  const channels = new Shape();
  channels.moveTo(X0, 0);
  for (const x of L.pinX) {
    channels.lineTo(x - CHANNEL, 0);
    channels.absarc(x, 0, CHANNEL, Math.PI, 0, true);
  }
  channels.lineTo(X1, 0);
  channels.lineTo(X1, 0.09);
  channels.lineTo(X0, 0.09);
  channels.closePath();
  return join(
    paint(slabX(ring, X0, X1), section(body)),
    paint(slabY(channels, L.shearY + 0.001, L.capY), section(body)),
    paint(new BoxGeometry(X1 - X0, 0.05, 0.09).translate((X0 + X1) / 2, L.capY + 0.025, -0.045), section(body)),
  );
}

function plug(): BufferGeometry {
  const face = new BoxGeometry(0.002, L.keyTop - L.keyBottom + 0.012, 0.034).translate(0.0335, (L.keyTop + L.keyBottom) / 2, 0);
  return join(paint(bar("x", L.plugR, 0.05, 0.56, [L.axisY, 0], 56), "#e0b23c"), paint(bar("x", 0.205, 0.035, 0.05, [L.axisY, 0], 56), "#e0b23c"), paint(face, "#3f2f08"));
}

function blade(): BufferGeometry {
  const s = new Shape();
  s.moveTo(-0.02, L.keyBottom + 0.05);
  s.lineTo(L.shoulderX - 0.02, L.keyBottom + 0.03);
  s.lineTo(L.shoulderX, L.keyBottom);
  s.lineTo(L.tipX - 0.035, L.keyBottom);
  s.lineTo(L.tipX, 0.285);
  const n = 220;
  for (let i = 0; i <= n; i++) {
    const x = L.tipX - ((L.tipX - L.shoulderX) * i) / n;
    s.lineTo(x, keyHeight(x));
  }
  s.lineTo(L.shoulderX - 0.02, L.keyTop - 0.03);
  s.lineTo(-0.02, L.keyTop - 0.05);
  s.closePath();
  return slabZ(s, -0.014, 0.014);
}

const BOW: P3 = [-0.045, 0.335, 0];
function bow(): BufferGeometry {
  const s = new Shape();
  s.absarc(BOW[0], BOW[1], 0.075, 0, Math.PI * 2, false);
  s.holes.push(hole(BOW[0] - 0.032, BOW[1], 0.018));
  return slabZ(s, -0.018, 0.018);
}

/** The flat of one cut, marked on the key's side. */
const bit = (i: number) => new BoxGeometry(0.02, L.cuts[i] - L.keyBottom, 0.0292).translate(L.pinX[i], (L.cuts[i] + L.keyBottom) / 2, 0);

function keyPin(i: number): BufferGeometry {
  const y = L.restY;
  const top = y + keyPinLength(i);
  return turned([[0, y], [0.006, y], [L.pinR, y + 0.013], [L.pinR, top - 0.002], [L.pinR - 0.002, top], [0, top]], 28).translate(L.pinX[i], 0, 0);
}
function driver(i: number): BufferGeometry {
  return turned([[0, 0], [L.pinR - 0.002, 0], [L.pinR, 0.002], [L.pinR, L.driver - 0.002], [L.pinR - 0.002, L.driver], [0, L.driver]], 28).translate(L.pinX[i], L.restY + keyPinLength(i), 0);
}

const N = [0, 1, 2, 3, 4];
const rest = lockAt(0);
const mid = (a: number, b: number) => (a + b) / 2;
export const LOCK_POSITIONS: Record<string, P3> = {
  housing: [mid(X0, X1), 0.47, -0.1],
  plug: [0.3, L.axisY, 0],
  shear: [mid(X0, X1), L.shearY, -0.02],
  blade: [mid(L.shoulderX, L.tipX) - L.slide, mid(L.keyBottom, L.keyTop), 0],
  bow: [BOW[0] - L.slide, BOW[1], 0],
  ...Object.fromEntries(
    N.flatMap((i): [string, P3][] => [
      [`bit${i + 1}`, [L.pinX[i] - L.slide, mid(L.keyBottom, L.cuts[i]), 0]],
      [`keypin${i + 1}`, [L.pinX[i], L.restY + keyPinLength(i) / 2, 0]],
      [`driver${i + 1}`, [L.pinX[i], rest.splits[i] + L.driver / 2, 0]],
      [`spring${i + 1}`, [L.pinX[i], mid(rest.splits[i] + L.driver, L.capY), 0]],
    ]),
  ),
};

/** Where a part's own origin is when the key is fully in: the key parts are drawn there and slid out by the rig. */
const inserted = (id: string): P3 => {
  const [x, y, z] = LOCK_POSITIONS[id];
  return [x + L.slide, y, z];
};

export function lockStatus(p: LockPose): string {
  if (p.turn > 0.001) return `All 5 splits on the shear line · plug turned ${Math.round((p.turn * 180) / Math.PI)}°`;
  if (p.free) return "All 5 splits on the shear line · plug free to turn";
  return `${p.aligned} of 5 splits on the shear line · plug blocked`;
}

/** What each step plays: a stretch of the bar (then back again), or a place to stand still. */
const PLAY: { from: number; to: number; seconds: number }[] = [
  { from: 0, to: 0, seconds: 1 },
  { from: 0, to: STAGES.inBy, seconds: 3.6 },
  { from: 0.6, to: 0.6, seconds: 1 },
  { from: STAGES.turnFrom, to: 1, seconds: 1.9 },
];
const TELLING = [0, 0.27, 0.6, 1];
const PAUSE = 1.4;

function rig(parts: Map<string, Mesh>): Rig {
  const get = (id: string) => parts.get(id)!;
  const key = ["blade", "bow", ...N.map((i) => `bit${i + 1}`)];
  const driven = new Set([...key, "plug", ...N.flatMap((i) => [`keypin${i + 1}`, `driver${i + 1}`, `spring${i + 1}`])]);
  let at = 0;
  let step = 0;
  let wait = 0;
  let way: 1 | -1 = 1;
  let arriving = false;
  let playing = true;
  let now = rest;

  /** Put a part at its place in the plug, turned with the plug about the plug's axis. */
  function inPlug(id: string, x: number, y: number) {
    const m = get(id);
    const r = y - L.axisY;
    m.position.set(x, L.axisY + r * Math.cos(now.turn), r * Math.sin(now.turn));
    m.rotation.x = now.turn;
  }
  function place() {
    now = lockAt(at);
    get("plug").rotation.x = now.turn;
    for (const id of key) inPlug(id, inserted(id)[0] + now.keyX, inserted(id)[1]);
    for (const i of N) {
      const len = keyPinLength(i);
      inPlug(`keypin${i + 1}`, L.pinX[i], now.tips[i] + len / 2);
      const split = now.splits[i];
      get(`driver${i + 1}`).position.y = split + L.driver / 2;
      const top = split + L.driver;
      const spring = get(`spring${i + 1}`);
      spring.position.y = (top + L.capY) / 2;
      spring.scale.y = (L.capY - top) / SPRING0;
    }
  }

  const timeline: Timeline = {
    label: "Drag to push the key in and turn it",
    segments: [
      { label: "Key slides in", color: "#64748b", span: STAGES.inBy },
      { label: "Lined up", color: "#0f9f6e", span: STAGES.turnFrom - STAGES.inBy },
      { label: "Turns", color: "#b7860b", span: 1 - STAGES.turnFrom },
    ],
    position: () => at,
    seek(p) {
      at = Math.min(1, Math.max(0, p));
      place();
    },
    playing: () => playing,
    setPlaying(on) {
      playing = on;
    },
    status: () => lockStatus(now),
  };
  place();
  return {
    driven,
    timeline,
    setStep(index, arrival) {
      step = Math.min(PLAY.length - 1, index);
      wait = 0;
      way = 1;
      playing = arrival !== "still";
      if (arrival !== "glide") at = arrival === "still" ? TELLING[step] : PLAY[step].from;
      arriving = arrival === "glide";
      place();
    },
    update(dt) {
      if (!playing || dt <= 0) return;
      const { from, to, seconds } = PLAY[step];
      if (arriving) {
        // Coming from another step: move along the bar to where this one begins, never jumping.
        const d = from - at;
        const move = dt * 0.75;
        at = Math.abs(d) <= move ? from : at + Math.sign(d) * move;
        arriving = at !== from;
      } else if (from !== to) {
        if (wait > 0) wait -= dt;
        else {
          // Back again three times as fast.
          at += ((way * dt * (to - from)) / seconds) * (way < 0 ? 3 : 1);
          if (at >= to || at <= from) {
            at = Math.min(to, Math.max(from, at));
            wait = way > 0 ? PAUSE : 0.5;
            way = way > 0 ? -1 : 1;
          }
        }
      } else return;
      place();
    },
    poses: 9,
    pose(i) {
      at = i / 8;
      place();
    },
    dispose() {},
  };
}

const spring = () => coil(0, 0, -SPRING0 / 2, SPRING0 / 2, 0.0125, 0.0019, 6);
const at = (id: string, g: BufferGeometry, pos = LOCK_POSITIONS[id]) => about(pos, g);
export const lock: SceneModel = {
  view: { az: 24, el: 13 },
  shapes: {
    housing: () => at("housing", housing()),
    plug: () => at("plug", plug()),
    shear: () => new BoxGeometry(X1 - X0, 0.005, 0.13),
    blade: () => at("blade", blade(), inserted("blade")),
    bow: () => at("bow", bow(), inserted("bow")),
    ...Object.fromEntries(
      N.flatMap((i): [string, () => BufferGeometry][] => [
        [`bit${i + 1}`, () => at("bit", bit(i), inserted(`bit${i + 1}`))],
        [`keypin${i + 1}`, () => at("", keyPin(i), LOCK_POSITIONS[`keypin${i + 1}`])],
        [`driver${i + 1}`, () => at("", driver(i), LOCK_POSITIONS[`driver${i + 1}`])],
        // Drawn at a fixed length; the rig squeezes it between the driver pin and the cap.
        [`spring${i + 1}`, spring],
      ]),
    ),
  },
  finish: {
    housing: { metalness: 0.35, roughness: 0.5, fade: 0.45 },
    plug: { metalness: 0.3, roughness: 0.35, fade: 0.5 },
    blade: { metalness: 0.5, roughness: 0.35 },
    bow: { metalness: 0.5, roughness: 0.35 },
    ...Object.fromEntries(N.flatMap((i) => [[`keypin${i + 1}`, { metalness: 0.4, roughness: 0.3 }], [`driver${i + 1}`, { metalness: 0.35, roughness: 0.3 }], [`spring${i + 1}`, { metalness: 0.5, roughness: 0.35, edges: false }]])),
  },
  rig,
};
