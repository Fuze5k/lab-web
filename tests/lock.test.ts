import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Scene } from "../src/core/scene";
import { positionsAt, WHOLE } from "../src/core/steps";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { lock, LOCK_POSITIONS } from "../src/models/lock";
import { keyHeight, keyPinLength, LOCK as L, lockAt, lockPose, STAGES } from "../src/models/lock-math";
import { lockShapes } from "../src/models/lock-shapes";

const scene: Scene = JSON.parse(readFileSync(new URL("../src/scenes/pin-tumbler-lock.json", import.meta.url), "utf8"));

describe("lock: the pins and the key", () => {
  it("without the key every driver pin crosses the shear line, so the plug is blocked", () => {
    const p = lockPose(0, 1);
    p.splits.forEach((s) => {
      expect(s).toBeLessThan(L.shearY - 0.02);
      expect(s + L.driver).toBeGreaterThan(L.shearY + 0.02);
    });
    expect(p.free).toBe(false);
    expect(p.turn).toBe(0);
  });
  it("with the key fully in, all five splits sit exactly on the line and the plug can turn", () => {
    const p = lockPose(1, 1);
    p.splits.forEach((s) => expect(s).toBeCloseTo(L.shearY, 6));
    expect(p.aligned).toBe(5);
    expect(p.turn).toBeCloseTo((L.turn * Math.PI) / 180, 9);
  });
  it("on the way in the key never runs through a pin, the plug stays blocked, and nothing jumps", () => {
    let before = lockPose(0, 1);
    for (let i = 1; i < 1000; i++) {
      const p = lockPose(i / 1000, 1);
      if (i < 985) expect(p.free).toBe(false);
      p.tips.forEach((t, k) => {
        expect(t).toBeGreaterThanOrEqual(keyHeight(L.pinX[k] - p.keyX) - 1e-9);
        expect(Math.abs(t - before.tips[k])).toBeLessThan(0.02);
        // Room is left for the spring under the cap.
        expect(p.splits[k] + L.driver).toBeLessThan(L.capY - 0.02);
      });
      before = p;
    }
  });
  it("starts with the key outside the lock", () => expect(L.tipX + lockPose(0, 0).keyX).toBeLessThan(0.035));
  it("a different key does not line the pins up", () => {
    const wrong = [0.38, 0.38, 0.38, 0.38, 0.38].map((h, i) => h + keyPinLength(i));
    expect(wrong.filter((s) => Math.abs(s - L.shearY) < 0.0015).length).toBeLessThan(5);
  });
  it("the bar goes from key outside, through lined up, to turned", () => {
    expect(lockAt(0).keyX).toBeCloseTo(-L.slide, 9);
    expect(lockAt(STAGES.inBy).free).toBe(true);
    expect(lockAt(0.6).turn).toBe(0);
    expect(lockAt(1).turn).toBeGreaterThan(1);
  });
});

describe("lock: the bar and the steps", () => {
  const machine = () => lock.rig!(new Map(scene.parts.map((p) => [p.id, new Mesh(undefined, new MeshStandardMaterial())])), new Group());
  it("in the steps where nothing moves, play has somewhere to go: the next step", () => {
    const rig = machine();
    const t = rig.timeline!;
    [true, false, true, false].forEach((rests, step) => {
      rig.setStep(step, "jump");
      expect(t.resting(), `step ${step + 1}`).toBe(rests);
      expect(t.playing()).toBe(!rests);
    });
  });
  it("before the steps the key goes in, turns, turns back and comes out, over and over", () => {
    const rig = machine();
    const t = rig.timeline!;
    rig.setStep(WHOLE, "jump");
    expect(t.resting()).toBe(false);
    let before = t.position();
    let ends = 0;
    let still = 0;
    for (let i = 0; i < 60 * 20; i++) {
      rig.update(1 / 60);
      const now = t.position();
      expect(Math.abs(now - before)).toBeLessThan(0.01);
      still = now === before ? still + 1 : 0;
      expect(still / 60).toBeLessThan(0.5);
      if (now !== before && (now === 0 || now === 1)) ends++;
      before = now;
    }
    expect(ends).toBeGreaterThanOrEqual(4);
    expect(t.stepAt(0.2, WHOLE)).toBe(WHOLE);
  });
  it("a place on the bar belongs to the step that tells about it, and the key stays where it was put", () => {
    const rig = machine();
    const t = rig.timeline!;
    expect([0, 0.2, 0.6, 0.9].map((p) => t.stepAt(p, 0))).toEqual([0, 1, 2, 3]);
    t.setPlaying(false);
    t.seek(0.9);
    rig.setStep(3, "hand");
    rig.update(1);
    expect(t.position()).toBeCloseTo(0.9, 9);
    expect(t.status()).toMatch(/^All 5 pins lined up · plug turned/);
    t.seek(0);
    expect(t.status()).toBe("0 of 5 pins lined up · plug blocked");
  });
});

describe("lock: the scene file and the drawing agree", () => {
  it("same parts, same places, with the key out and with the key in", () => {
    expect(Object.keys(lockShapes).sort()).toEqual(scene.parts.map((p) => p.id).sort());
    for (const p of scene.parts) p.pos.forEach((v, i) => expect(v, p.id).toBeCloseTo(LOCK_POSITIONS[p.id][i], 3));
    const inAt = positionsAt(scene, 2);
    const p = lockPose(1, 0);
    for (let i = 0; i < 5; i++) {
      expect(inAt.get(`keypin${i + 1}`)![1]).toBeCloseTo(p.tips[i] + keyPinLength(i) / 2, 4);
      expect(inAt.get(`driver${i + 1}`)![1]).toBeCloseTo(p.splits[i] + L.driver / 2, 4);
      expect(inAt.get(`bit${i + 1}`)![0]).toBeCloseTo(L.pinX[i], 6);
    }
  });
});
