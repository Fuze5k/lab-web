// How the heat pump is drawn; its shapes are in heat-pump-shapes.ts.
import type { SceneModel } from "./types";

export const heatPump: SceneModel = {
  view: { az: 25, el: 14 },
  arrows: 1.35,
  finish: {
    house: { roughness: 0.85, fade: 0.55, glassFrom: 50 },
    case: { metalness: 0.2, roughness: 0.6, fade: 0.5, glassFrom: 62 },
    ground: { roughness: 0.9, fade: 0.55 },
    condenser: { metalness: 0.35, roughness: 0.4 },
    evaporator: { metalness: 0.35, roughness: 0.4 },
    hotpipe: { metalness: 0.4, roughness: 0.3, edges: false },
    coldpipe: { metalness: 0.4, roughness: 0.3, edges: false },
    compressor: { metalness: 0.25, roughness: 0.35 },
    fan: { metalness: 0.2, roughness: 0.4 },
  },
};
