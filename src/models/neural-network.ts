// How the neural network is drawn: plain spheres and bars from its scene file. Every layer keeps a pale shade of its own
// colour, nothing casts a shadow (under balls in the air shadows look like more balls), and the error meter comes in only
// when the text gets to it.
import type { SceneModel } from "./types";

const neurons = ["in1", "in2", "in3", "hid1", "hid2", "hid3", "hid4", "out1", "out2"];
/** The step "The answer is compared". */
const COMPARED = 2;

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
};
