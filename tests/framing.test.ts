import { describe, expect, it } from "vitest";
import { centreOf, clearances, type Direction, fitView, outline, sphereDirections, type Viewport } from "../src/viewer/framing";

const FOV = 28;
/** Window sizes the site has to survive: the model's stage inside each of them, with the space its buttons cover. */
const stages: Record<string, Viewport> = {
  "laptop 1440x900": { width: 1040, height: 832, insets: { top: 30, right: 0, bottom: 60, left: 0 }, margin: 50 },
  "full HD 1920x1080": { width: 1520, height: 1012, insets: { top: 30, right: 0, bottom: 130, left: 0 }, margin: 56 },
  "phone 390x844": { width: 390, height: 440, insets: { top: 0, right: 0, bottom: 120, left: 0 }, margin: 23 },
  "small phone 320x568": { width: 320, height: 300, insets: { top: 0, right: 0, bottom: 120, left: 0 }, margin: 18 },
  "phone on its side 844x390": { width: 500, height: 330, insets: { top: 0, right: 0, bottom: 60, left: 0 }, margin: 20 },
  "ultrawide 3440x1440": { width: 3040, height: 1372, insets: { top: 30, right: 0, bottom: 60, left: 0 }, margin: 56 },
};

/** Repeatable pseudo-random numbers. */
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
function cloud(seed: number, w: number, h: number, d: number): number[] {
  const r = random(seed);
  return Array.from({ length: 300 }, () => [(r() - 0.5) * w, r() * h, (r() - 0.5) * d]).flat();
}
const bodies = { "wide and flat": cloud(1, 1.2, 0.3, 0.6), "tall and thin": cloud(2, 0.2, 1.1, 0.2), "a full box": cloud(3, 1.2, 1.1, 1.2), "a thin sheet": cloud(4, 1.1, 0.7, 0.02) };
const directions: Direction[] = [
  { az: 33, el: 20 },
  { az: 0, el: 0 },
  { az: 90, el: 5 },
  { az: -140, el: 60 },
  { az: 200, el: 88 },
];

describe("framing: the whole model with a margin, at every window size and from every side", () => {
  for (const [stage, vp] of Object.entries(stages)) {
    for (const [body, points] of Object.entries(bodies)) {
      it(`${stage}: ${body}`, () => {
        const target = centreOf(points);
        for (const dir of directions) {
          const fit = fitView(points, target, dir, FOV, vp);
          const c = clearances(points, target, dir, FOV, vp, fit);
          const slack = { left: c.left - vp.insets.left - vp.margin, right: c.right - vp.insets.right - vp.margin, top: c.top - vp.insets.top - vp.margin, bottom: c.bottom - vp.insets.bottom - vp.margin };
          for (const v of Object.values(slack)) expect(v).toBeGreaterThan(-0.5);
          // As large as it can be: one direction is filled. And centred: the same room on opposite sides.
          expect(Math.min(...Object.values(slack))).toBeLessThan(1);
          expect(Math.abs(slack.left - slack.right)).toBeLessThan(1);
          expect(Math.abs(slack.top - slack.bottom)).toBeLessThan(1);
        }
      });
    }
  }
  it("the thinned outline stands in for the full shape to within a few pixels", () => {
    const vp = stages["laptop 1440x900"];
    for (const points of Object.values(bodies)) {
      const thin = outline(points, sphereDirections(220));
      expect(thin.length).toBeLessThan(points.length);
      const target = centreOf(thin);
      const fit = fitView(thin, target, directions[0], FOV, vp);
      const c = clearances(points, target, directions[0], FOV, vp, fit);
      expect(Math.min(c.left, c.right, c.top - vp.insets.top, c.bottom - vp.insets.bottom)).toBeGreaterThan(vp.margin - 8);
    }
  });
});
