import files from "virtual:shape-files";

const asked = new Map<string, Promise<Uint8Array | null>>();

/** Fetch a scene's ready-made shapes. null: there is no such file, it did not arrive, or this browser cannot unpack it. */
export function shapeFile(id: string): Promise<Uint8Array | null> {
  let p = asked.get(id);
  if (!p) {
    p = (async () => {
      if (!files[id] || typeof DecompressionStream === "undefined") return null;
      const res = await fetch(files[id]);
      if (!res.ok || !res.body) return null;
      return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    })().catch(() => null);
    asked.set(id, p);
  }
  return p;
}
