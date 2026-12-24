export type { SceneViewer } from "./viewer";

let started: Promise<typeof import("./bundle")> | null = null;

/** Start (or join) the download of the 3D part, and hand it over once the page has had a chance to draw itself. */
export function load3d(): Promise<typeof import("./bundle")> {
  started ??= import("./bundle");
  return started.then((m) => new Promise((ok) => requestAnimationFrame(() => setTimeout(() => ok(m)))));
}
