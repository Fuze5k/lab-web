import { engine } from "./engine";
import type { SceneModel } from "./types";

/** Drawn models for the bundled scenes, by scene id. */
export const models: Record<string, SceneModel> = {
  "four-stroke-engine": engine,
};
