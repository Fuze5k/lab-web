import { engine } from "./engine";
import { lock } from "./lock";
import type { SceneModel } from "./types";

/** Drawn models for the bundled scenes, by scene id. */
export const models: Record<string, SceneModel> = {
  "four-stroke-engine": engine,
  "pin-tumbler-lock": lock,
};
