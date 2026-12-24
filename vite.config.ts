import { gzipSync } from "node:zlib";
import { defineConfig, type Plugin, runnerImport } from "vite";

/**
 * Work done once, when the site is built, instead of in every visitor's browser before the first picture.
 *
 * `virtual:shape-files`: the shapes of the bundled scenes, shipped as small files; the module is a table from scene to
 * address. During development it is empty, and the shapes are built in the browser. The files are compressed here, because
 * a static host does not compress a file type it does not know.
 * `virtual:room-light`: the studio light and its blurred copies.
 */
function readyMade(): Plugin {
  const SHAPES = "virtual:shape-files";
  const LIGHT = "virtual:room-light";
  let building = false;
  return {
    name: "ready-made",
    configResolved(config) {
      building = config.command === "build";
    },
    resolveId: (id) => (id === SHAPES || id === LIGHT ? `\0${id}` : undefined),
    async load(id) {
      if (id === `\0${LIGHT}`) {
        const { module } = await runnerImport<typeof import("./src/viewer/room-light")>("./src/viewer/room-light.ts");
        return `export default ${JSON.stringify(module.bakeLight())};`;
      }
      if (id !== `\0${SHAPES}`) return;
      if (!building) return "export default {};";
      const { packAll } = (await runnerImport<typeof import("./src/models/pack")>("./src/models/pack.ts")).module;
      const lines = Object.entries(packAll()).map(([scene, bytes]) => {
        const ref = this.emitFile({ type: "asset", name: `${scene}.bin`, source: gzipSync(bytes, { level: 9 }) });
        return `${JSON.stringify(scene)}: import.meta.ROLLUP_FILE_URL_${ref}`;
      });
      return `export default { ${lines.join(", ")} };`;
    },
    // Ask for the 3D part together with the page's own code instead of after it.
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const chunk = Object.values(ctx.bundle ?? {}).find((c) => c.type === "chunk" && c.facadeModuleId?.endsWith("/viewer/bundle.ts"));
        return chunk ? [{ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, fetchpriority: "low", href: `./${chunk.fileName}` }, injectTo: "head" }] : [];
      },
    },
  };
}

// Relative base: the built site works from any path (GitHub Pages project page, Cloudflare Pages, a plain folder server).
export default defineConfig({ base: "./", plugins: [readyMade()], build: { target: "es2022", chunkSizeWarningLimit: 900 } });
