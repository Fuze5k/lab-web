import { engine } from "./engine";
import { greenhouse } from "./greenhouse";
import { heatPump } from "./heat-pump";
import { hydroDam } from "./hydro-dam";
import { lock } from "./lock";
import type { SceneModel } from "./types";

/** Drawn models for the bundled scenes, by scene id. A scene without one is drawn from the plain shapes in its file. */
export const models: Record<string, SceneModel> = {
  "four-stroke-engine": engine,
  "greenhouse-effect": greenhouse,
  "heat-pump": heatPump,
  "hydro-dam": hydroDam,
  "pin-tumbler-lock": lock,
};
