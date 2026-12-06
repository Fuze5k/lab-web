import type { Scene } from "./core/scene";
import { validate } from "./core/validator";

export interface CatalogEntry {
  scene: Scene;
  tag: string;
  /** Step shown in the gallery thumbnail (0-based). */
  thumbStep: number;
}

const files = import.meta.glob<Scene>("./scenes/*.json", { eager: true, import: "default" });

const META: Record<string, { tag: string; thumbStep: number; order: number }> = {
  "heat-pump": { tag: "Energy", thumbStep: 2, order: 0 },
  "four-stroke-engine": { tag: "Engines", thumbStep: 2, order: 1 },
  "pin-tumbler-lock": { tag: "Mechanisms", thumbStep: 3, order: 2 },
  "hydro-dam": { tag: "Energy", thumbStep: 3, order: 3 },
  "greenhouse-effect": { tag: "Earth science", thumbStep: 2, order: 4 },
  "neural-network": { tag: "Computing", thumbStep: 1, order: 5 },
};

export const catalog: CatalogEntry[] = Object.entries(files)
  .map(([path, scene]) => {
    const issues = validate(scene);
    if (issues.length) throw new Error(`Bundled scene ${path} is invalid: ${issues[0].path} ${issues[0].message}`);
    const meta = META[scene.id];
    if (!meta) throw new Error(`Bundled scene ${scene.id} has no catalog entry`);
    return { scene, tag: meta.tag, thumbStep: meta.thumbStep, order: meta.order };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ scene, tag, thumbStep }) => ({ scene, tag, thumbStep }));

export const byId = (id: string) => catalog.find((c) => c.scene.id === id);
