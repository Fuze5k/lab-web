import { readFileSync } from "node:fs";
import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import type { Scene } from "../src/core/scene";
import { dotAt, engine, ORIGINS, POSITIONS } from "../src/models/engine";
import { advance, CAM_Y, camRadius, ENGINE as E, FULLY_OPEN, PACE, pose, SPARK_AT, strokeOf, valveOpening } from "../src/models/engine-math";

const scene: Scene = JSON.parse(readFileSync(new URL("../src/scenes/four-stroke-engine.json", import.meta.url), "utf8"));
const cycle = Array.from({ length: 1440 }, (_, i) => i / 2);

describe("engine: the parts are linked", () => {
  it("the rod always joins the crank pin to the piston pin, and never changes length", () => {
    for (const deg of cycle) {
      const p = pose(deg);
      expect(Math.hypot(p.pin[0], p.pistonY - p.pin[1])).toBeCloseTo(E.rod, 9);
      expect(Math.hypot(p.pin[0], p.pin[1] - E.crankY)).toBeCloseTo(E.throw, 9);
      // The tilt handed to the drawing puts the rod's upper eye on the cylinder's axis, at the piston pin.
      expect(p.pin[0] - E.rod * Math.sin(p.rodTilt)).toBeCloseTo(0, 9);
      expect(p.pin[1] + E.rod * Math.cos(p.rodTilt)).toBeCloseTo(p.pistonY, 9);
    }
  });
  it("the drawn crank's pin sits where the rod's lower eye is", () => {
    for (const deg of cycle) {
      const p = pose(deg);
      expect(-E.throw * Math.sin(p.crankTurn)).toBeCloseTo(p.pin[0], 9);
      expect(E.crankY + E.throw * Math.cos(p.crankTurn)).toBeCloseTo(p.pin[1], 9);
    }
  });
  it("the piston goes down, up, down, up: at the top at 0 and 360, at the bottom at 180 and 540", () => {
    const y = (d: number) => pose(d).crownY;
    for (const [from, to, sign] of [[0, 180, -1], [180, 360, 1], [360, 540, -1], [540, 720, 1]] as const)
      for (let d = from + 1; d < to; d++) expect(Math.sign(y(d) - y(d - 1))).toBe(sign);
    expect(y(0) - y(180)).toBeCloseTo(2 * E.throw, 9);
  });
});

describe("engine: valves and spark follow the crank", () => {
  it("intake opens only on the intake stroke, exhaust only on the exhaust stroke, both shut while squeezing and burning", () => {
    for (const deg of cycle) {
      const s = strokeOf(deg);
      if (s !== 0) expect(valveOpening("intake", deg)).toBe(0);
      if (s !== 3) expect(valveOpening("exhaust", deg)).toBe(0);
    }
    expect(valveOpening("intake", 90)).toBeCloseTo(1, 9);
    expect(valveOpening("exhaust", 630)).toBeCloseTo(1, 9);
  });
  it("the cam's surface touches the valve stem at every angle, at half the crank's speed", () => {
    for (const deg of cycle) {
      const p = pose(deg);
      const turned = (p.camTurn * 180) / Math.PI;
      for (const [open, lift] of [[FULLY_OPEN.intake, p.intakeLift], [FULLY_OPEN.exhaust, p.exhaustLift]] as const) {
        const nose = -90 + open / 2;
        const surface = CAM_Y - camRadius(-90 - turned - nose);
        expect(surface).toBeCloseTo(E.stemTop - lift, 9);
      }
    }
  });
  it("an open valve never reaches the piston", () => {
    for (const deg of cycle) {
      const p = pose(deg);
      expect(0.763 - Math.max(p.intakeLift, p.exhaustLift) - p.crownY).toBeGreaterThan(0.01);
    }
  });
  it("the spark comes once per cycle, just before the top of the compression stroke, and burning starts with it", () => {
    const lit = cycle.filter((d) => pose(d).spark > 0);
    expect(lit[0]).toBe(SPARK_AT);
    expect(SPARK_AT).toBeGreaterThan(330);
    expect(SPARK_AT).toBeLessThan(360);
    expect(pose(SPARK_AT - 1).burned).toBe(0);
    expect(pose(400).burned).toBe(1);
  });
});

describe("engine: the gas stays above the piston", () => {
  it("no dot is ever inside or below the piston, above the roof while in the cylinder, or outside the bore", () => {
    for (let deg = 0; deg < 720; deg += 2) {
      const p = pose(deg);
      for (let i = 0; i < 54; i++) {
        const { at, size, state } = dotAt(i, deg);
        if (size === 0) continue;
        expect(at.y).toBeGreaterThan(p.crownY + 0.005);
        if (state === "inside") {
          expect(at.y).toBeLessThan(E.roof);
          expect(Math.hypot(at.x, at.z)).toBeLessThan(E.bore);
        }
      }
    }
  });
  it("fresh gas comes in from the left, burnt gas leaves to the right, none is left over", () => {
    const states = (deg: number) => new Set(Array.from({ length: 54 }, (_, i) => dotAt(i, deg).state));
    expect(states(1)).toEqual(new Set(["outside"]));
    expect(states(90)).toContain("entering");
    for (const d of [180, 270, 359, 450, 540]) expect(states(d)).toEqual(new Set(["inside"]));
    expect(states(630)).toContain("leaving");
    expect(states(719)).toEqual(new Set(["gone"]));
    for (let i = 0; i < 54; i++) {
      for (let d = 0; d < 180; d += 5) if (dotAt(i, d).state === "entering") expect(dotAt(i, d).at.x).toBeLessThan(E.bore);
      for (let d = 540; d < 720; d += 5) if (dotAt(i, d).state === "leaving") expect(dotAt(i, d).at.x).toBeGreaterThan(-E.bore);
    }
  });
});

describe("engine: playing a step", () => {
  it("only ever turns forward, shows the step's stroke slowly, pauses at its end, and comes round again", () => {
    for (const focus of [0, 1, 2, 3] as const) {
      let s = { deg: 0, paused: 0 };
      let slow = 0;
      let paused = 0;
      let turned = 0;
      const dt = 1 / 60;
      for (let i = 0; i < 60 * 20; i++) {
        const next = advance(s.deg, dt, focus, s.paused);
        const step = (next.deg - s.deg + 720) % 720;
        expect(step).toBeLessThan(20);
        turned += step;
        if (next.paused > 0) paused += dt;
        else if (step < 2) slow += dt;
        s = next;
      }
      expect(turned).toBeGreaterThan(720 * 2.5);
      expect(paused).toBeGreaterThan(2);
      expect(slow).toBeGreaterThan(6);
    }
  });
  it("survives a long frame and an even run", () => {
    expect(advance(170, 30, 0, 0).deg).toBeLessThan(720);
    expect(advance(0, PACE.steady, null, 0).deg).toBeCloseTo(180, 6);
  });
});

describe("engine: the scene file and the drawing agree", () => {
  const part = (id: string) => scene.parts.find((p) => p.id === id)!;
  it("every part has a drawn shape, and its origin is where the file says", () => {
    expect(Object.keys(engine.shapes!).sort()).toEqual(scene.parts.map((p) => p.id).sort());
    for (const p of scene.parts) p.pos.forEach((v, i) => expect(v).toBeCloseTo(POSITIONS[p.id][i], 4));
    expect(part("piston").pos[1]).toBeCloseTo(ORIGINS.piston[1], 6);
  });
  it("each origin lies inside its drawn shape, and nothing is drawn outside the model space", () => {
    // The gas is one unit tall: the rig stretches it from the piston to the roof.
    for (const p of scene.parts.filter((q) => q.id !== "gas")) {
      const g: BufferGeometry = engine.shapes![p.id]();
      const box = new Box3().setFromBufferAttribute(g.getAttribute("position") as never).expandByScalar(0.001);
      expect(box.containsPoint({ x: 0, y: 0, z: 0 } as never), p.id).toBe(true);
      expect(box.max.y + p.pos[1], p.id).toBeLessThan(1.101);
      expect(Math.max(Math.abs(box.min.x + p.pos[0]), Math.abs(box.max.x + p.pos[0])), p.id).toBeLessThan(0.6);
    }
  });
  it("the step positions in the file are the crank's end positions", () => {
    [180, 359.999, 540, 719.999].forEach((deg, i) => {
      const at = Object.fromEntries((scene.steps[i].moves ?? []).map((m) => [m.part, m.pos]));
      expect(at.piston[1]).toBeCloseTo(pose(deg).pistonY, 4);
      expect(at.rod[1]).toBeCloseTo((pose(deg).pistonY + pose(deg).pin[1]) / 2, 4);
    });
  });
});
