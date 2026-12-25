import type { Scene } from "./core/scene";
import { validate } from "./core/validator";

export interface CatalogEntry {
  scene: Scene;
  /** Name in the menu and on the button that leads to it. */
  short: string;
  tag: string;
  /** Step shown in the gallery thumbnail (0-based). */
  thumbStep: number;
  /** What the page says while the whole thing is at work, before the steps. */
  whole: Words;
}

export interface Words {
  title: string;
  text: string;
}

const files = import.meta.glob<Scene>("./scenes/*.json", { eager: true, import: "default" });

const META: Record<string, { short: string; tag: string; thumbStep: number; order: number; whole: Words }> = {
  "heat-pump": {
    short: "Heat pump",
    tag: "Energy",
    thumbStep: 2,
    order: 0,
    whole: { title: "The whole heat pump, running", text: "One fluid goes round and round. It picks up heat from the cold air outside and gives it off inside the house." },
  },
  "four-stroke-engine": {
    short: "Four-stroke engine",
    tag: "Engines",
    thumbStep: 2,
    order: 1,
    whole: { title: "The whole engine, running", text: "Fuel burns above the piston and pushes it down. The rod and the crank turn that push into rotation, again and again." },
  },
  "pin-tumbler-lock": {
    short: "Pin tumbler lock",
    tag: "Mechanisms",
    thumbStep: 1,
    order: 2,
    whole: { title: "The right key, in one go", text: "The key slides in, all five stacks of pins line up, and the plug turns. Then it turns back and the key comes out." },
  },
  "hydro-dam": {
    short: "Hydro dam",
    tag: "Energy",
    thumbStep: 3,
    order: 3,
    whole: { title: "The whole dam at work", text: "Water falls from the lake, spins the turbine with the generator above it, and leaves into the river. Wires carry the electricity away." },
  },
  "greenhouse-effect": {
    short: "Greenhouse effect",
    tag: "Earth science",
    thumbStep: 2,
    order: 4,
    whole: { title: "Everything at once", text: "Sunlight comes in and warms the ground. The ground sends heat up; gases in the air catch much of it and send part of it down again." },
  },
  "neural-network": {
    short: "Neural network",
    tag: "Computing",
    thumbStep: 4,
    order: 5,
    whole: { title: "The whole network, learning", text: "Numbers run forward to an answer, the error runs back, the weights are nudged. Round after round the error shrinks." },
  },
};

export const catalog: CatalogEntry[] = Object.entries(files)
  .map(([path, scene]) => {
    // The tests check the bundled scenes; a visitor's browser need not do it again on every visit.
    const issues = import.meta.env.DEV ? validate(scene) : [];
    if (issues.length) throw new Error(`Bundled scene ${path} is invalid: ${issues[0].path} ${issues[0].message}`);
    const meta = META[scene.id];
    if (!meta) throw new Error(`Bundled scene ${scene.id} has no catalog entry`);
    return { scene, short: meta.short, tag: meta.tag, thumbStep: meta.thumbStep, whole: meta.whole, order: meta.order };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ scene, short, tag, thumbStep, whole }) => ({ scene, short, tag, thumbStep, whole }));

export const byId = (id: string) => catalog.find((c) => c.scene.id === id);

/** The explainer after this one; after the last comes the first. */
export const after = (id: string) => catalog[(catalog.findIndex((c) => c.scene.id === id) + 1) % catalog.length];
