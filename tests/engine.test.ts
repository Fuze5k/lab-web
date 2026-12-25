import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Scene } from "../src/core/scene";
import { WHOLE } from "../src/core/steps";
import { Box3, type BufferGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { dotAt, engine } from "../src/models/engine";
import { advance, CAM_Y, camLift, camOutline, ENGINE as E, FULLY_OPEN, PACE, pose, SHOWN, SPARK_AT, strokeOf, strokeShownAt, valveOpening } from "../src/models/engine-math";
import { engineShapes, ORIGINS, POSITIONS } from "../src/models/engine-shapes";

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
  it("the cam touches the domed tip of the valve at every angle, and neither cuts into it nor lets go of it", () => {
    for (const [open, which] of [[FULLY_OPEN.intake, "intakeLift"], [FULLY_OPEN.exhaust, "exhaustLift"]] as const) {
      // As drawn: nose towards the stem when the valve is fully open, then turned with the camshaft.
      const cam = camOutline(-90 + open / 2, 1);
      for (let deg = 0; deg < 720; deg += 5) {
        const p = pose(deg);
        const [cos, sin] = [Math.cos(p.camTurn), Math.sin(p.camTurn)];
        const dome = E.stemTop - p[which] - E.tipR;
        const plate = E.stemTop - p[which] - E.retainer.down;
        let gap = Infinity;
        let room = Infinity;
        cam.forEach(([x, y], i) => {
          const [x2, y2] = cam[(i + 1) % cam.length];
          const [ax, ay] = [x * cos - y * sin, CAM_Y + x * sin + y * cos];
          const [bx, by] = [x2 * cos - y2 * sin, CAM_Y + x2 * sin + y2 * cos];
          // Distance from the dome's centre to this stretch of the outline.
          const t = Math.min(1, Math.max(0, (-ax * (bx - ax) + (dome - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
          gap = Math.min(gap, Math.hypot(ax + t * (bx - ax), ay + t * (by - ay) - dome) - E.tipR);
          // The plate the spring pushes on stays clear of the cam over its whole width.
          if (Math.abs(ax) < E.retainer.r) room = Math.min(room, ay - plate);
        });
        expect(Math.abs(gap), `${which} at ${deg}`).toBeLessThan(2e-4);
        expect(room, `plate at ${deg}`).toBeGreaterThan(0.001);
      }
    }
  });
  it("the cam lifts the valve by what the drawing says", () => {
    for (const deg of cycle) {
      const p = pose(deg);
      const turned = (p.camTurn * 180) / Math.PI;
      expect(camLift(-turned - FULLY_OPEN.intake / 2)).toBeCloseTo(p.intakeLift, 9);
      expect(camLift(-turned - FULLY_OPEN.exhaust / 2)).toBeCloseTo(p.exhaustLift, 9);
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
  const dt = 1 / 60;
  it("a step shows its own stroke, slowly and forward, holds the end, and starts over; no other stroke is ever run through", () => {
    for (const focus of [0, 1, 2, 3] as const) {
      const [from, to] = SHOWN[focus];
      let s: { deg: number; paused: number; ended?: boolean } = { deg: from, paused: 0 };
      let held = 0;
      let rounds = 0;
      for (let i = 0; i < 60 * 20; i++) {
        const next = advance(s.deg, dt, focus, s.paused);
        expect(next.deg).toBeGreaterThanOrEqual(from);
        expect(next.deg).toBeLessThan(to);
        if (next.ended) {
          rounds++;
          expect(next.deg).toBe(from);
        } else expect(next.deg - s.deg).toBeGreaterThanOrEqual(0);
        expect(next.deg - s.deg).toBeLessThan(2);
        if (next.paused > 0) held += dt;
        s = next;
      }
      expect(rounds).toBeGreaterThanOrEqual(4);
      expect(held / rounds).toBeGreaterThan(PACE.pause - 0.1);
    }
  });
  it("coming from the stroke before, the crank runs on forward to where the stroke begins", () => {
    let s = { deg: 60, paused: 0 };
    for (let i = 0; i < 30; i++) {
      const next = advance(s.deg, dt, 1, s.paused);
      expect(next.deg).toBeGreaterThan(s.deg);
      s = next;
    }
    expect(strokeShownAt(s.deg)).toBe(1);
  });
  it("only the last step runs the whole cycle, evenly, and says when it is through", () => {
    expect(advance(0, PACE.steady, null, 0)).toEqual({ deg: 180, paused: 0, ended: false });
    expect(advance(715, 0.1, null, 0).ended).toBe(true);
    const long = advance(170, 30, 0, 0).deg;
    expect(long).toBeLessThan(180);
  });
});

describe("engine: the bar, the text and the machine say the same", () => {
  const machine = () => engine.rig!(new Map(scene.parts.map((p) => [p.id, new Mesh(engineShapes[p.id](), new MeshStandardMaterial())])), new Group());
  it("every place on the bar belongs to the step about its stroke; the last step fits them all", () => {
    const t = machine().timeline!;
    for (let deg = 1; deg < 720; deg += 7) {
      for (const step of [0, 1, 2, 3]) {
        const fits = t.stepAt(deg / 720, step);
        expect(deg >= SHOWN[fits][0] && deg < SHOWN[fits][1], `${deg}`).toBe(true);
      }
      expect(t.stepAt(deg / 720, 4)).toBe(4);
    }
  });
  it("turning it by hand to another stroke changes the step but leaves the crank and the pause alone", () => {
    const rig = machine();
    rig.setStep(0, "jump");
    rig.timeline!.setPlaying(false);
    rig.timeline!.seek(450 / 720);
    rig.setStep(2, "hand");
    rig.update(1);
    expect(rig.timeline!.position() * 720).toBeCloseTo(450, 6);
    expect(rig.timeline!.playing()).toBe(false);
  });
  it("announces a jump, so that the old picture can fade, instead of racing through the other strokes", () => {
    const rig = machine();
    let cuts = 0;
    rig.onCut = () => cuts++;
    rig.setStep(3, "jump");
    let before = rig.timeline!.position() * 720;
    for (let i = 0; i < 60 * 6; i++) {
      const seen = cuts;
      rig.update(1 / 60);
      const now = rig.timeline!.position() * 720;
      if (cuts === seen) expect(Math.abs(now - before)).toBeLessThan(2);
      before = now;
    }
    expect(cuts).toBe(1);
    rig.setStep(0, "glide");
    expect(rig.timeline!.position() * 720).toBeGreaterThan(530);
    rig.setStep(3, "glide");
    expect(cuts).toBe(1);
    rig.setStep(1, "glide");
    expect(cuts).toBe(2);
  });
  it("before the steps the whole engine runs: all four strokes, evenly, without a stop or a cut", () => {
    const rig = machine();
    let cuts = 0;
    rig.onCut = () => cuts++;
    rig.setStep(WHOLE, "jump");
    let before = rig.timeline!.position() * 720;
    const strokes = new Set<number>();
    for (let i = 0; i < 60 * PACE.lively * 9; i++) {
      rig.update(1 / 60);
      const now = rig.timeline!.position() * 720;
      const moved = (now - before + 720) % 720;
      expect(moved).toBeCloseTo(180 / PACE.lively / 60, 6);
      strokes.add(strokeShownAt(now));
      before = now;
    }
    expect(strokes.size).toBe(4);
    expect(cuts).toBe(0);
    expect([0.1, 0.4, 0.6, 0.9].map((p) => rig.timeline!.stepAt(p, WHOLE))).toEqual([WHOLE, WHOLE, WHOLE, WHOLE]);
  });
});

describe("engine: the scene file and the drawing agree", () => {
  const part = (id: string) => scene.parts.find((p) => p.id === id)!;
  it("every part has a drawn shape, and its origin is where the file says", () => {
    expect(Object.keys(engineShapes).sort()).toEqual(scene.parts.map((p) => p.id).sort());
    for (const p of scene.parts) p.pos.forEach((v, i) => expect(v).toBeCloseTo(POSITIONS[p.id][i], 4));
    expect(part("piston").pos[1]).toBeCloseTo(ORIGINS.piston[1], 6);
  });
  it("each origin lies inside its drawn shape, and nothing is drawn outside the model space", () => {
    // The gas is one unit tall: the rig stretches it from the piston to the roof.
    for (const p of scene.parts.filter((q) => q.id !== "gas")) {
      const g: BufferGeometry = engineShapes[p.id]();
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
