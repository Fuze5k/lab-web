// How the neural network is drawn: plain spheres and bars from its scene file. Every layer keeps a pale shade of its own
// colour, nothing casts a shadow (under balls in the air shadows look like more balls), and the error meter comes in only
// when the text gets to it.
import type { Mesh } from "three";
import { WHOLE } from "../core/steps";
import type { Rig, SceneModel } from "./types";

const neurons = ["in1", "in2", "in3", "hid1", "hid2", "hid3", "hid4", "out1", "out2"];
/** The step "The answer is compared". */
const COMPARED = 2;
/** The step "Repeat until it learns": the error has dropped. Its place is also in the scene file, for the plain drawing. */
const LEARNED = 4;
export const LOW = 0.28;
/** While the whole network learns: rounds until the error is low, seconds for each, and a rest before it starts over. */
const ROUNDS = 5;
const ROUND = 2.6;
const REST = 1.6;
/** Forward and backward share the same lines, so they take turns: half a round each. */
const FORWARD: ReadonlySet<string> = new Set(["forward_a", "forward_b", "forward_c"]);
const BACKWARD: ReadonlySet<string> = new Set(["backward", "backward_b"]);

/** Moves the error marker: it sinks a little with every round, while the error runs back. */
function rig(parts: Map<string, Mesh>): Rig {
  const loss = parts.get("loss")!;
  const high = loss.position.y;
  let aim = high;
  let learning = false;
  let time = 0;
  /** Each round takes off a part of what is left, so the first ones help most. */
  const height = (rounds: number) => LOW + ((high - LOW) * (0.55 ** rounds - 0.55 ** ROUNDS)) / (1 - 0.55 ** ROUNDS);
  const machine: Rig = {
    driven: new Set(["loss"]),
    setStep(step, arrival) {
      learning = step === WHOLE && arrival !== "still";
      time = 0;
      aim = step >= LEARNED ? LOW : high;
      if (arrival !== "glide" || learning) loss.position.y = aim;
    },
    update(dt) {
      if (!learning) {
        loss.position.y += (aim - loss.position.y) * (1 - Math.exp(-dt * 9));
        return;
      }
      time += dt;
      if (time > ROUNDS * ROUND + REST) {
        machine.onCut?.();
        time = 0;
      }
      const n = Math.min(ROUNDS, Math.floor(time / ROUND));
      const f = Math.max(0, (time / ROUND - n) * 2 - 1);
      const to = Math.min(ROUNDS, n + 1);
      loss.position.y = height(n) + (height(to) - height(n)) * f * f * (3 - 2 * f);
    },
    flowsNow: () => (!learning ? null : time < ROUNDS * ROUND && time % ROUND > ROUND / 2 ? BACKWARD : FORWARD),
    poses: 2,
    pose(i) {
      loss.position.y = i ? LOW : high;
    },
    dispose() {},
  };
  return machine;
}

export const neuralNetwork: SceneModel = {
  view: { az: 14, el: 10 },
  finish: {
    ...Object.fromEntries(neurons.map((id) => [id, { fade: 0.62, shadow: false }])),
    rail: { fade: 0.5, shadow: false, from: COMPARED },
    loss: { fade: 0.5, shadow: false, from: COMPARED },
  },
  labels: [
    { text: "error: high", at: [0.55, 0.965, 0], color: "#b91c1c", size: 0.034, from: COMPARED },
    { text: "error: low", at: [0.55, 0.155, 0], color: "#047857", size: 0.034, from: COMPARED },
  ],
  rig,
};
