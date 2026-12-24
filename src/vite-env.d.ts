/// <reference types="vite/client" />

/** Address of the ready-made shapes of each bundled scene (see vite.config.ts); empty during development. */
declare module "virtual:shape-files" {
  const files: Record<string, string>;
  export default files;
}

/** The studio light, worked out when the site is built (see viewer/room-light.ts). */
declare module "virtual:room-light" {
  const light: string;
  export default light;
}
