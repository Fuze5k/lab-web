// The lock's shapes: a pin tumbler lock with the housing cut open along the middle so the pin channels show. Built when the
// site is built (see pack.ts). Positions come from lock-math.ts.
import { BoxGeometry, type BufferGeometry, Shape, type Vector3 } from "three";
import { BOW, HOUSING, inserted, LOCK_POSITIONS, SPRING0 } from "./lock";
import { keyHeight, keyPinLength, LOCK as L } from "./lock-math";
import { about, bar, coil, hole, join, paint, slabX, slabY, slabZ, turned } from "./shapes";

const [X0, X1] = HOUSING;
const N = [0, 1, 2, 3, 4];
const CUT = "#53627f";
const section = (body: string, cut = CUT) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.002 ? cut : body);
const CHANNEL = 0.0185;

function housing(): BufferGeometry {
  const body = "#aeb8c9";
  const ring = new Shape();
  const inner = L.plugR + 0.002;
  const outer = 0.226;
  const open = Math.asin(0.04 / inner);
  ring.absarc(0, L.axisY, outer, -Math.PI / 2, Math.PI / 2 - Math.asin(0.04 / outer), false);
  ring.absarc(0, L.axisY, inner, Math.PI / 2 - open, -Math.PI / 2, true);
  ring.closePath();
  const channels = new Shape();
  channels.moveTo(X0, 0);
  for (const x of L.pinX) {
    channels.lineTo(x - CHANNEL, 0);
    channels.absarc(x, 0, CHANNEL, Math.PI, 0, true);
  }
  channels.lineTo(X1, 0);
  channels.lineTo(X1, 0.09);
  channels.lineTo(X0, 0.09);
  channels.closePath();
  return join(
    paint(slabX(ring, X0, X1), section(body)),
    paint(slabY(channels, L.shearY + 0.001, L.capY), section(body)),
    paint(new BoxGeometry(X1 - X0, 0.05, 0.09).translate((X0 + X1) / 2, L.capY + 0.025, -0.045), section(body)),
  );
}

function plug(): BufferGeometry {
  const face = new BoxGeometry(0.002, L.keyTop - L.keyBottom + 0.012, 0.034).translate(0.0335, (L.keyTop + L.keyBottom) / 2, 0);
  return join(paint(bar("x", L.plugR, 0.05, 0.56, [L.axisY, 0], 56), "#e0b23c"), paint(bar("x", 0.205, 0.035, 0.05, [L.axisY, 0], 56), "#e0b23c"), paint(face, "#3f2f08"));
}

function blade(): BufferGeometry {
  const s = new Shape();
  s.moveTo(-0.02, L.keyBottom + 0.05);
  s.lineTo(L.shoulderX - 0.02, L.keyBottom + 0.03);
  s.lineTo(L.shoulderX, L.keyBottom);
  s.lineTo(L.tipX - 0.035, L.keyBottom);
  s.lineTo(L.tipX, 0.285);
  const n = 220;
  for (let i = 0; i <= n; i++) {
    const x = L.tipX - ((L.tipX - L.shoulderX) * i) / n;
    s.lineTo(x, keyHeight(x));
  }
  s.lineTo(L.shoulderX - 0.02, L.keyTop - 0.03);
  s.lineTo(-0.02, L.keyTop - 0.05);
  s.closePath();
  return slabZ(s, -0.014, 0.014);
}

function bow(): BufferGeometry {
  const s = new Shape();
  s.absarc(BOW[0], BOW[1], 0.075, 0, Math.PI * 2, false);
  s.holes.push(hole(BOW[0] - 0.032, BOW[1], 0.018));
  return slabZ(s, -0.018, 0.018);
}

/** The flat of one cut, marked on the key's side. */
const bit = (i: number) => new BoxGeometry(0.02, L.cuts[i] - L.keyBottom, 0.0292).translate(L.pinX[i], (L.cuts[i] + L.keyBottom) / 2, 0);

function keyPin(i: number): BufferGeometry {
  const y = L.restY;
  const top = y + keyPinLength(i);
  return turned([[0, y], [0.006, y], [L.pinR, y + 0.013], [L.pinR, top - 0.002], [L.pinR - 0.002, top], [0, top]], 28).translate(L.pinX[i], 0, 0);
}
function driver(i: number): BufferGeometry {
  return turned([[0, 0], [L.pinR - 0.002, 0], [L.pinR, 0.002], [L.pinR, L.driver - 0.002], [L.pinR - 0.002, L.driver], [0, L.driver]], 28).translate(L.pinX[i], L.restY + keyPinLength(i), 0);
}

const spring = () => coil(0, 0, -SPRING0 / 2, SPRING0 / 2, 0.0125, 0.0019, 6);
const at = (id: string, g: BufferGeometry, pos = LOCK_POSITIONS[id]) => about(pos, g);
export const lockShapes: Record<string, () => BufferGeometry> = {
  housing: () => at("housing", housing()),
  plug: () => at("plug", plug()),
  shear: () => new BoxGeometry(X1 - X0, 0.005, 0.13),
  blade: () => at("blade", blade(), inserted("blade")),
  bow: () => at("bow", bow(), inserted("bow")),
  ...Object.fromEntries(
    N.flatMap((i): [string, () => BufferGeometry][] => [
      [`bit${i + 1}`, () => at("bit", bit(i), inserted(`bit${i + 1}`))],
      [`keypin${i + 1}`, () => at("", keyPin(i), LOCK_POSITIONS[`keypin${i + 1}`])],
      [`driver${i + 1}`, () => at("", driver(i), LOCK_POSITIONS[`driver${i + 1}`])],
      // Drawn at a fixed length; the rig squeezes it between the driver pin and the cap.
      [`spring${i + 1}`, spring],
    ]),
  ),
};
