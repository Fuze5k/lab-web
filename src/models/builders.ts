import type { BufferGeometry } from "three";
import { drawn } from "../viewer/drawn";
import { engineShapes } from "./engine-shapes";
import { greenhouseShapes } from "./greenhouse-shapes";
import { heatPumpShapes } from "./heat-pump-shapes";
import { hydroDamShapes } from "./hydro-dam-shapes";
import { models } from "./index";
import { lockShapes } from "./lock-shapes";
import type { Shapes } from "./types";

/** Functions that build the real shapes, in scene units around each part's own position. */
export const builders: Record<string, Record<string, () => BufferGeometry>> = {
  "four-stroke-engine": engineShapes,
  "greenhouse-effect": greenhouseShapes,
  "heat-pump": heatPumpShapes,
  "hydro-dam": hydroDamShapes,
  "pin-tumbler-lock": lockShapes,
};

/** Build a scene's shapes here and now. The site ships them ready-made; this is the way without those files. */
export const build = (id: string): Shapes =>
  Object.fromEntries(Object.entries(builders[id] ?? {}).map(([part, make]) => [part, drawn(make, make, models[id].finish?.[part]?.edges ?? true)]));
