import { engine } from "./engine";
import { greenhouse } from "./greenhouse";
import { heatPump } from "./heat-pump";
import { hydroDam } from "./hydro-dam";
import { lock } from "./lock";
import { neuralNetwork } from "./neural-network";
import type { SceneModel } from "./types";

/** How the bundled scenes are drawn, by scene id. Their shapes come separately: see builders.ts and pack.ts. */
export const models: Record<string, SceneModel> = {
  "four-stroke-engine": engine,
  "greenhouse-effect": greenhouse,
  "heat-pump": heatPump,
  "hydro-dam": hydroDam,
  "neural-network": neuralNetwork,
  "pin-tumbler-lock": lock,
};
