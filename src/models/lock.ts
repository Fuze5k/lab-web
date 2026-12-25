// The lock's moving part: every position comes from lock-math.ts. Its shapes are in lock-shapes.ts.
import type { Mesh } from "three";
import { WHOLE } from "../core/steps";
import { keyPinLength, LOCK as L, lockAt, type LockPose, STAGES } from "./lock-math";
import type { P3, Rig, SceneModel, Timeline } from "./types";

/** Where the housing begins and ends along x. */
export const HOUSING = [0.065, 0.55] as const;
const [X0, X1] = HOUSING;
/** Length a spring is drawn at; the rig squeezes it between the driver pin and the cap. */
export const SPRING0 = 0.1;
export const BOW: P3 = [-0.045, 0.335, 0];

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
export const inserted = (id: string): P3 => {
  const [x, y, z] = LOCK_POSITIONS[id];
  return [x + L.slide, y, z];
};

export function lockStatus(p: LockPose): string {
  if (p.turn > 0.001) return `All 5 pins lined up · plug turned ${Math.round((p.turn * 180) / Math.PI)}°`;
  if (p.free) return "All 5 pins lined up · plug can turn";
  return `${p.aligned} of 5 pins lined up · plug blocked`;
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
/** Before the steps: in, turn, back and out in one go. */
const ALL = { from: 0, to: 1, seconds: 4.4 };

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
  const play = () => (step === WHOLE ? ALL : PLAY[step]);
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
    playing: () => playing && !timeline.resting(),
    setPlaying(on) {
      playing = on;
    },
    resting: () => play().from === play().to && !arriving,
    stepAt: (p, step) => (step === WHOLE ? step : p < 0.015 ? 0 : p < STAGES.inBy ? 1 : p < STAGES.turnFrom ? 2 : 3),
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
      arriving = false;
      // Moved here by hand: the text follows, the key stays where the visitor put it.
      if (arrival === "hand") return;
      playing = arrival !== "still";
      if (arrival !== "glide") at = arrival === "still" ? (TELLING[step] ?? 1) : play().from;
      arriving = arrival === "glide";
      place();
    },
    update(dt) {
      if (!playing || dt <= 0) return;
      const { from, to, seconds } = play();
      if (arriving) {
        // Coming from another step: move along the bar to where this one begins, never jumping.
        const d = from - at;
        const move = dt * 0.75;
        at = Math.abs(d) <= move ? from : at + Math.sign(d) * move;
        arriving = at !== from;
      } else if (from !== to) {
        if (wait > 0) wait -= dt;
        else {
          // Back again three times as fast; the whole way in and out at one even speed.
          const whole = step === WHOLE;
          at += ((way * dt * (to - from)) / seconds) * (way < 0 && !whole ? 3 : 1);
          if (at >= to || at <= from) {
            at = Math.min(to, Math.max(from, at));
            wait = whole ? 0.35 : way > 0 ? PAUSE : 0.5;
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

export const lock: SceneModel = {
  view: { az: 24, el: 13 },
  finish: {
    housing: { metalness: 0.35, roughness: 0.5, fade: 0.45, glassFrom: 60 },
    plug: { metalness: 0.3, roughness: 0.35, fade: 0.5 },
    blade: { metalness: 0.5, roughness: 0.35 },
    bow: { metalness: 0.5, roughness: 0.35 },
    ...Object.fromEntries(N.flatMap((i) => [[`keypin${i + 1}`, { metalness: 0.4, roughness: 0.3 }], [`driver${i + 1}`, { metalness: 0.35, roughness: 0.3 }], [`spring${i + 1}`, { metalness: 0.5, roughness: 0.35, edges: false }]])),
  },
  rig,
};
