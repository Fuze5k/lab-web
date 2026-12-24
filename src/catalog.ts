import type { Scene } from "./core/scene";
import { validate } from "./core/validator";

export interface CatalogEntry {
  scene: Scene;
  /** Name in the menu and on the button that leads to it. */
  short: string;
  tag: string;
  /** Step shown in the gallery thumbnail (0-based). */
  thumbStep: number;
}

const files = import.meta.glob<Scene>("./scenes/*.json", { eager: true, import: "default" });

const META: Record<string, { short: string; tag: string; thumbStep: number; order: number }> = {
  "heat-pump": { short: "Heat pump", tag: "Energy", thumbStep: 2, order: 0 },
  "four-stroke-engine": { short: "Four-stroke engine", tag: "Engines", thumbStep: 2, order: 1 },
  "pin-tumbler-lock": { short: "Pin tumbler lock", tag: "Mechanisms", thumbStep: 1, order: 2 },
  "hydro-dam": { short: "Hydro dam", tag: "Energy", thumbStep: 3, order: 3 },
  "greenhouse-effect": { short: "Greenhouse effect", tag: "Earth science", thumbStep: 2, order: 4 },
  "neural-network": { short: "Neural network", tag: "Computing", thumbStep: 4, order: 5 },
};

export const catalog: CatalogEntry[] = Object.entries(files)
  .map(([path, scene]) => {
    // The tests check the bundled scenes; a visitor's browser need not do it again on every visit.
    const issues = import.meta.env.DEV ? validate(scene) : [];
    if (issues.length) throw new Error(`Bundled scene ${path} is invalid: ${issues[0].path} ${issues[0].message}`);
    const meta = META[scene.id];
    if (!meta) throw new Error(`Bundled scene ${scene.id} has no catalog entry`);
    return { scene, short: meta.short, tag: meta.tag, thumbStep: meta.thumbStep, order: meta.order };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ scene, short, tag, thumbStep }) => ({ scene, short, tag, thumbStep }));

export const byId = (id: string) => catalog.find((c) => c.scene.id === id);

/** The explainer after this one; after the last comes the first. */
export const after = (id: string) => catalog[(catalog.findIndex((c) => c.scene.id === id) + 1) % catalog.length];
