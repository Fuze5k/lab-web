import { readdirSync, readFileSync } from "node:fs";
import { Box3, Color, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";
import type { Scene } from "../src/core/scene";
import { positionsAt, WHOLE } from "../src/core/steps";
import { models } from "../src/models";
import { build, builders } from "../src/models/builders";
import { COLD, HEAT_PUMP_POSITIONS, HOT } from "../src/models/heat-pump-shapes";
import { DAM_POSITIONS, PENSTOCK, POWER } from "../src/models/hydro-dam-shapes";
import { LOW, neuralNetwork } from "../src/models/neural-network";
import { pack } from "../src/models/pack";
import { unpack } from "../src/viewer/unpack";

const dir = new URL("../src/scenes/", import.meta.url);
const scenes: Scene[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const byId = (id: string) => scenes.find((s) => s.id === id)!;
const flow = (id: string, f: string) => byId(id).flows!.find((x) => x.id === f)!.points;

describe("drawn models belong to their scene files", () => {
  for (const [id, model] of Object.entries(models)) {
    it(`${id}: shapes only for parts that exist, built without errors, inside the model space, around the part's origin`, () => {
      const scene = byId(id);
      for (const [partId, build] of Object.entries(builders[id] ?? {})) {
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
    for (const [id, shapes] of Object.entries(builders)) {
      let n = 0;
      for (const build of Object.values(shapes)) {
        const g = build();
        n += (g.index?.count ?? g.getAttribute("position").count) / 3;
      }
      expect(n, id).toBeLessThan(150_000);
    }
  });
});

describe("the ready-made shape files say the same as the drawings", () => {
  for (const id of Object.keys(builders)) {
    it(`${id}: every triangle, direction, colour, edge and outline survives packing`, () => {
      const drawn = build(id);
      const read = unpack(pack(id));
      expect(Object.keys(read).sort()).toEqual(Object.keys(drawn).sort());
      for (const [part, want] of Object.entries(drawn)) {
        const got = read[part];
        const g = want.geometry;
        const P = g.getAttribute("position");
        const box = new Box3().setFromBufferAttribute(P as never);
        // Half a step of the grid, a little more for rounding.
        const fine = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) / 16383 + 1e-6;
        const index = got.geometry.index!;
        const corners = g.index?.count ?? P.count;
        expect(index.count, part).toBe(corners);
        let worst = 0;
        let turned = 0;
        let tint = 0;
        for (let i = 0; i < corners; i++) {
          const from = g.index ? g.index.getX(i) : i;
          const to = index.getX(i);
          for (let k = 0; k < 3; k++) {
            worst = Math.max(worst, Math.abs(P.getComponent(from, k) - got.geometry.getAttribute("position").getComponent(to, k)));
            turned = Math.max(turned, Math.abs(g.getAttribute("normal").getComponent(from, k) - got.geometry.getAttribute("normal").getComponent(to, k)));
            if (g.getAttribute("color")) tint = Math.max(tint, Math.abs(g.getAttribute("color").getComponent(from, k) - got.geometry.getAttribute("color").getComponent(to, k)));
          }
        }
        expect(worst, part).toBeLessThan(fine);
        expect(turned, part).toBeLessThan(0.006);
        expect(tint, part).toBeLessThan(0.01);
        expect(!!got.edges, part).toBe(!!want.edges?.getAttribute("position").count);
        if (want.edges && got.edges) expect(got.edges.index!.count, part).toBe(want.edges.getAttribute("position").count);
        expect(got.outline.length, part).toBe(want.outline.length);
        expect(got.outline.reduce((most, v, i) => Math.max(most, Math.abs(v - want.outline[i])), 0), part).toBeLessThan(fine);
      }
    });
  }
});

describe("the texts, the files and the drawings belong together", () => {
  it("heat pump and dam: every drawn part is where its file says", () => {
    for (const [id, places] of [["heat-pump", HEAT_PUMP_POSITIONS], ["hydro-dam", DAM_POSITIONS]] as const)
      for (const p of byId(id).parts) if (places[p.id]) p.pos.forEach((v, i) => expect(v, `${id} ${p.id}`).toBeCloseTo(places[p.id][i], 3));
  });
  it("a cut-open part that can turn to glass is never one that a step needs solid to be understood", () => {
    for (const [id, model] of Object.entries(models))
      for (const [part, f] of Object.entries(model.finish ?? {})) if (f.glassFrom) expect(f.glassFrom, `${id} ${part}`).toBeGreaterThan(Math.hypot(model.view!.az, model.view!.el) + 15);
  });
  it("neural network: while it learns, the error only sinks, ends where the last step has it, and starts over", () => {
    const at = (n: number) => positionsAt(byId("neural-network"), n).get("loss")!;
    expect(at(4)[1]).toBe(LOW);
    const loss = new Mesh();
    loss.position.set(...at(WHOLE));
    const rig = neuralNetwork.rig!(new Map([["loss", loss]]), new Group());
    let cuts = 0;
    rig.onCut = () => cuts++;
    rig.setStep(WHOLE, "jump");
    let before = loss.position.y;
    let lowest = 1;
    const shown = new Set<string>();
    let last: string[] = [];
    for (let i = 0; i < 60 * 35; i++) {
      const seen = cuts;
      rig.update(1 / 60);
      if (cuts === seen) expect(loss.position.y).toBeLessThanOrEqual(before + 1e-9);
      const now = [...rig.flowsNow!()!];
      now.forEach((f) => shown.add(f));
      // The error only drops while the arrows run back, and the two directions are never there together.
      if (cuts === seen && loss.position.y < before - 1e-6) expect([...last, ...now]).toContain("backward");
      last = now;
      expect(now.includes("backward") && now.includes("forward_a")).toBe(false);
      before = loss.position.y;
      lowest = Math.min(lowest, before);
    }
    expect(cuts).toBe(2);
    expect(lowest).toBeCloseTo(LOW, 6);
    expect([...shown].sort()).toEqual(byId("neural-network").flows!.map((f) => f.id).sort());
    rig.setStep(4, "jump");
    expect(loss.position.y).toBe(LOW);
    expect(rig.flowsNow!()).toBeNull();
    rig.setStep(2, "still");
    expect(loss.position.y).toBe(at(2)[1]);
  });
  it("a part that comes in later is not named by an earlier step", () => {
    for (const [id, model] of Object.entries(models))
      byId(id).steps.forEach((s, i) => {
        for (const part of s.highlight ?? []) expect(model.finish?.[part]?.from ?? 0, `${id} step ${i + 1} ${part}`).toBeLessThanOrEqual(i);
      });
  });
  it("heat pump: the pipe that carries the arrows is one of the step's parts", () => {
    const pipe: Record<string, string> = { hot_side: "hotpipe", cold_side: "coldpipe" };
    byId("heat-pump").steps.forEach((s, i) => {
      if (s.highlight?.length) for (const f of s.flows ?? []) if (pipe[f]) expect(s.highlight, `step ${i + 1}`).toContain(pipe[f]);
    });
  });
  it("greenhouse: the last step has more gas and more arrows going down than the third", () => {
    const from = (n: number) => byId("greenhouse-effect").parts.filter((p) => p.id.startsWith("gas") && (models["greenhouse-effect"].finish![p.id].from ?? 0) <= n).length;
    expect(from(2)).toBe(6);
    expect(from(4)).toBe(11);
    const down = (n: number) => (byId("greenhouse-effect").steps[n].flows ?? []).filter((f) => f.startsWith("ir_back")).length + models["greenhouse-effect"].flows!.filter((f) => f.steps.includes(n)).length;
    expect(down(4)).toBeGreaterThan(down(2));
  });
  it("greenhouse: no two molecules touch", () => {
    const gases = byId("greenhouse-effect").parts.filter((p) => p.id.startsWith("gas"));
    gases.forEach((a, i) => gases.slice(i + 1).forEach((b) => expect(Math.hypot(...a.pos.map((v, k) => v - b.pos[k])), `${a.id} ${b.id}`).toBeGreaterThan(0.095)));
  });
});

describe("paths run through what they are about", () => {
  const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  it("heat pump: refrigerant arrows stay in the drawn tubes", () => {
    for (const [id, tube] of [["hot_side", HOT], ["cold_side", COLD]] as const) {
      expect(flow("heat-pump", id)).toHaveLength(tube.length);
      flow("heat-pump", id).forEach((p, i) => expect(near(p, tube[i])).toBeLessThan(1e-9));
    }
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
