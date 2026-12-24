import { readdirSync, readFileSync } from "node:fs";
import { Box3, Color } from "three";
import { describe, expect, it } from "vitest";
import type { Scene } from "../src/core/scene";
import { models } from "../src/models";
import { COLD, HOT } from "../src/models/heat-pump";
import { PENSTOCK, POWER } from "../src/models/hydro-dam";

const dir = new URL("../src/scenes/", import.meta.url);
const scenes: Scene[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const byId = (id: string) => scenes.find((s) => s.id === id)!;
const flow = (id: string, f: string) => byId(id).flows!.find((x) => x.id === f)!.points;

describe("drawn models belong to their scene files", () => {
  for (const [id, model] of Object.entries(models)) {
    it(`${id}: shapes only for parts that exist, built without errors, inside the model space, around the part's origin`, () => {
      const scene = byId(id);
      for (const [partId, build] of Object.entries(model.shapes ?? {})) {
        const part = scene.parts.find((p) => p.id === partId);
        expect(part, partId).toBeDefined();
        const g = build();
        const pos = g.getAttribute("position");
        expect(pos.count, partId).toBeGreaterThan(3);
        for (const v of pos.array) if (!Number.isFinite(v)) throw new Error(`${partId} has a broken vertex`);
        if (partId === "gas") continue;
        const box = new Box3().setFromBufferAttribute(pos as never).translate({ x: part!.pos[0], y: part!.pos[1], z: part!.pos[2] } as never);
        expect(box.min.y, partId).toBeGreaterThan(-0.08);
        expect(box.max.y, partId).toBeLessThan(1.11);
        // The camera frames whatever is drawn; this keeps the drawings near the space the format allows.
        for (const v of [box.min.x, box.max.x, box.min.z, box.max.z]) expect(Math.abs(v), partId).toBeLessThan(0.62);
        expect(box.expandByScalar(0.005).containsPoint({ x: part!.pos[0], y: part!.pos[1], z: part!.pos[2] } as never), partId).toBe(true);
      }
      for (const partId of Object.keys(model.finish ?? {})) expect(scene.parts.some((p) => p.id === partId), partId).toBe(true);
    });
  }
  it("a model does not get heavy: at most 150 000 triangles per scene", () => {
    for (const [id, model] of Object.entries(models)) {
      let n = 0;
      for (const build of Object.values(model.shapes ?? {})) {
        const g = build();
        n += (g.index?.count ?? g.getAttribute("position").count) / 3;
      }
      expect(n, id).toBeLessThan(150_000);
    }
  });
});

describe("paths run through what they are about", () => {
  const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  it("heat pump: refrigerant arrows stay in the drawn tubes", () => {
    expect(flow("heat-pump", "hot_side")).toEqual(HOT);
    expect(flow("heat-pump", "cold_side")).toEqual(COLD);
  });
  it("dam: water runs down the penstock to the turbine, electricity starts at the generator and follows the wire", () => {
    const water = flow("hydro-dam", "water");
    for (const p of PENSTOCK.slice(1)) expect(Math.min(...water.map((q) => near(p, q)))).toBeLessThan(0.012);
    const turbine = byId("hydro-dam").parts.find((p) => p.id === "turbine")!;
    expect(Math.min(...water.map((q) => near(turbine.pos, q)))).toBeLessThan(0.04);
    flow("hydro-dam", "power").forEach((p, i) => expect(near(p, POWER[i])).toBeLessThan(0.002));
    const generator = byId("hydro-dam").parts.find((p) => p.id === "generator")!;
    expect(Math.hypot(water.at(-1)![1] - 0.055, POWER[0][0] - generator.pos[0])).toBeLessThan(0.001);
  });
  it("greenhouse: infrared from the ground ends at a gas molecule, and what comes back starts there", () => {
    const gases = byId("greenhouse-effect").parts.filter((p) => p.id.startsWith("gas"));
    for (const [up, back] of [["ir_up", "ir_back"], ["ir_up_b", "ir_back_b"]]) {
      const end = flow("greenhouse-effect", up).at(-1)!;
      const start = flow("greenhouse-effect", back)[0];
      const hit = gases.find((g) => near(g.pos, end) < 0.05);
      expect(hit).toBeDefined();
      expect(near(hit!.pos, start)).toBeLessThan(0.03);
    }
  });
  it("path colours stand out from the pale stage (contrast of at least 2 to 1 with white)", () => {
    for (const s of scenes)
      for (const f of s.flows ?? []) {
        const c = new Color(f.color);
        const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
        expect(1.05 / (lum + 0.05), `${s.id} ${f.id} ${f.color}`).toBeGreaterThan(2);
      }
  });
});
