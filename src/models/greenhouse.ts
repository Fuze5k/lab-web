// Greenhouse effect: a slab of land and sea under a layer of air. Nothing is to scale.
import { BoxGeometry, type BufferGeometry, ConeGeometry, Shape, SphereGeometry } from "three";
import { join, type P3, paint, slabY } from "./shapes";
import type { SceneModel } from "./types";

function surface(): BufferGeometry {
  // Seen from above, (x, depth): a coastline between sea (left) and land (right).
  const coast: [number, number][] = [[-0.08, -0.25], [-0.02, -0.16], [-0.1, -0.06], [-0.05, 0.05], [-0.13, 0.15], [-0.08, 0.25]];
  const land = new Shape();
  land.moveTo(...coast[0]);
  coast.slice(1).forEach((p) => land.lineTo(...p));
  land.lineTo(0.55, 0.25);
  land.lineTo(0.55, -0.25);
  land.closePath();
  const hill = (x: number, z: number, r: number, h: number, c: string) => paint(new SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / r, 1).translate(x, 0.028, z), c);
  const tree = (x: number, z: number, s: number) => paint(new ConeGeometry(0.014 * s, 0.045 * s, 10).translate(x, 0.028 + 0.022 * s, z), "#14532d");
  return join(
    paint(new BoxGeometry(1.1, 0.06, 0.5).translate(0, -0.006, 0), (_, n) => (n.y > 0.9 ? "#2f7fc1" : "#5b4a3a")),
    paint(slabY(land, 0.012, 0.03), "#4b9a5b"),
    hill(0.33, -0.13, 0.12, 0.05, "#3f8650"),
    hill(0.18, -0.17, 0.08, 0.032, "#57a567"),
    hill(0.45, 0.02, 0.075, 0.03, "#57a567"),
    ...([[0.05, 0.08, 1], [0.09, 0.11, 1.2], [0.12, 0.06, 0.9], [0.32, 0.13, 1.1], [0.36, 0.17, 0.9], [0.4, 0.12, 1.2], [0.24, 0.19, 1]] as const).map(([x, z, s]) => tree(x, z, s)),
  );
}

const ball = (r: number, p: P3, color: string) => paint(new SphereGeometry(r, 18, 12).translate(...p), color);
const CARBON = "#3f4a5f";
const OXYGEN = "#e25555";
const HYDROGEN = "#f3f6fb";

/** Carbon dioxide: three atoms in a line. */
const co2 = () => join(ball(0.021, [0, 0, 0], CARBON), ball(0.0185, [-0.032, 0, 0], OXYGEN), ball(0.0185, [0.032, 0, 0], OXYGEN)).rotateZ(0.35).rotateY(0.4);
/** Water vapour: bent. */
const h2o = () => join(ball(0.022, [0, 0, 0], OXYGEN), ball(0.0135, [-0.022, -0.017, 0], HYDROGEN), ball(0.0135, [0.022, -0.017, 0], HYDROGEN));
/** Methane: carbon with four hydrogens. */
const ch4 = () => {
  const k = 0.0145;
  return join(ball(0.0215, [0, 0, 0], CARBON), ...([[k, k, k], [-k, -k, k], [-k, k, -k], [k, -k, -k]] as P3[]).map((p) => ball(0.0125, p, HYDROGEN)));
};

const cloud = () => join(...([[0, 0, 0, 0.05], [-0.055, -0.012, 0.01, 0.036], [0.055, -0.01, -0.005, 0.04], [0.02, 0.018, 0.02, 0.036], [-0.025, 0.012, -0.025, 0.036]] as const).map(([x, y, z, r]) => ball(r, [x, y, z], "#ffffff")));

const sun = () => {
  const rays = Array.from({ length: 12 }, (_, i) => paint(new ConeGeometry(0.009, 0.035, 10).translate(0, 0.108, 0).rotateZ((i / 12) * Math.PI * 2), "#f59e0b"));
  return join(paint(new SphereGeometry(0.08, 40, 26), "#fbbf24"), ...rays);
};

export const greenhouse: SceneModel = {
  view: { az: 22, el: 13 },
  shapes: { surface, sun, cloud, gas1: co2, gas2: h2o, gas3: co2, gas4: ch4, gas5: h2o, gas6: ch4 },
  finish: {
    surface: { roughness: 0.75, fade: 0.55 },
    cloud: { roughness: 1, edges: false },
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`gas${i}`, { edges: false }])),
    sun: { edges: false, roughness: 0.7, fade: 0.4, shadow: false },
    atmosphere: { roughness: 0.2 },
  },
};
