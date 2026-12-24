// How the dam is drawn; its shapes are in hydro-dam-shapes.ts.
import type { SceneModel } from "./types";

export const hydroDam: SceneModel = {
  view: { az: 24, el: 15 },
  finish: {
    rock: { roughness: 0.95, fade: 0.5 },
    dam: { roughness: 0.85, fade: 0.55, glassFrom: 62 },
    powerhouse: { roughness: 0.8, fade: 0.6, glassFrom: 58 },
    reservoir: { roughness: 0.15, fade: 0.55 },
    tailwater: { roughness: 0.15, fade: 0.55 },
    penstock: { edges: false, roughness: 0.25, fade: 0.55 },
    turbine: { metalness: 0.4, roughness: 0.35 },
    shaft: { metalness: 0.6, roughness: 0.3 },
    generator: { metalness: 0.3, roughness: 0.4 },
    lines: { edges: false },
    coils: { metalness: 0.5, roughness: 0.4 },
  },
};
