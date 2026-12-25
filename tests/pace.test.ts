import { describe, expect, it } from "vitest";
import { Pace, QUALITY } from "../src/viewer/pace";

/** Feed it `seconds` of frames, each taking what `cost` says at the current level. */
function run(cost: (level: number) => number, seconds = 20) {
  const set: number[] = [];
  const pace = new Pace((level) => set.push(level));
  for (let t = 0; t < seconds * 1000; ) {
    const gap = cost(pace.level);
    pace.frame(gap);
    t += gap;
  }
  return { set, level: pace.level };
}

describe("quality follows the speed of the device", () => {
  it("leaves a fast device alone", () => expect(run(() => 16.7)).toEqual({ set: [], level: 0 }));
  it("goes down until it is quick enough, and no further", () => {
    expect(run((l) => [40, 22, 12][l])).toEqual({ set: [1], level: 1 });
    expect(run((l) => [90, 50, 24][l])).toEqual({ set: [1, 2], level: 2 });
    expect(run((l) => [200, 90, 40][l])).toEqual({ set: [2], level: 2 });
  });
  it("on a very slow device it reaches the lowest level within seconds", () => {
    let t = 0;
    const pace = new Pace(() => {});
    while (pace.level < QUALITY.length - 1 && t < 60000) {
      const gap = [400, 250, 150][pace.level];
      pace.frame(gap);
      t += gap;
    }
    expect(t).toBeLessThan(4000);
  });
  it("even at one frame in three seconds", () => {
    const pace = new Pace(() => {});
    for (let i = 0; i < 5; i++) pace.frame(3000);
    expect(pace.level).toBe(QUALITY.length - 1);
  });
  it("takes the lower quality back if it does not help, and leaves it there", () => expect(run(() => 33.3)).toEqual({ set: [1, 0], level: 0 }));
  it("ignores the gap after a hidden tab, and keeps a level it is told to hold", () => {
    const set: number[] = [];
    const pace = new Pace((l) => set.push(l));
    for (let i = 0; i < 200; i++) {
      if (i % 20 === 0) pace.rest();
      pace.frame(i % 20 ? 16.7 : 60000);
    }
    pace.hold(0);
    for (let i = 0; i < 200; i++) pace.frame(90);
    expect(set).toEqual([]);
  });
});
