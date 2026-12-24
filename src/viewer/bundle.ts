// Everything that needs three.js, in one lazily loaded piece: the page's text and buttons do not wait for it.
import { models } from "../models";
import type { SceneModel, Shapes } from "../models/types";
import { shapeFile } from "./shape-files";
import { unpack } from "./unpack";

export { SceneViewer } from "./viewer";

export interface Look {
  model: SceneModel;
  shapes: Shapes;
}

const ready = new Map<string, Promise<Look>>();

/** Everything needed to draw a bundled scene. The shapes come ready-made; without the file they are built here, which takes longer. */
export function lookOf(id: string): Promise<Look> {
  let look = ready.get(id);
  if (!look) {
    look = (async () => {
      const model = models[id] ?? {};
      const bytes = await shapeFile(id);
      if (bytes) {
        try {
          return { model, shapes: unpack(bytes) };
        } catch {
          // A damaged file: fall through and build the shapes.
        }
      }
      return { model, shapes: (await import("../models/builders")).build(id) };
    })();
    ready.set(id, look);
  }
  return look;
}
