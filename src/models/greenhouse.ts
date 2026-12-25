// How the greenhouse effect is drawn; its shapes are in greenhouse-shapes.ts.
import type { Flow } from "../core/scene";
import type { P3, SceneModel } from "./types";

/** The step "More gas, more warming": more molecules, and more infrared sent back down. */
const MORE = 4;
const down = (id: string, points: P3[]): Flow => ({ id, label: "Infrared sent back", color: "#dc2626", points, speed: 0.3, dots: 4 });

export const greenhouse: SceneModel = {
  view: { az: 22, el: 13 },
  flows: [
    { flow: down("ir_back_c", [[-0.18, 0.44, 0], [-0.25, 0.26, 0.05], [-0.31, 0.06, 0.08]]), steps: [MORE] },
    { flow: down("ir_back_d", [[0.46, 0.6, 0.02], [0.5, 0.34, 0.07], [0.52, 0.09, 0.12]]), steps: [MORE] },
  ],
  finish: {
    surface: { roughness: 0.75, fade: 0.55 },
    cloud: { roughness: 1, edges: false },
    ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`gas${i + 1}`, { edges: false, fade: 0.8, from: i < 6 ? 0 : MORE, inWhole: i < 6 }])),
    sun: { edges: false, roughness: 0.7, fade: 0.4, shadow: false },
    atmosphere: { roughness: 0.2 },
  },
};
