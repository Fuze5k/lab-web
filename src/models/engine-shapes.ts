// The engine's shapes: one cylinder of a petrol engine, cut open down the middle. Everything in front of the plane z = 0 is
// removed, except the moving parts. Built when the site is built (see pack.ts), not in the visitor's browser.
import { BoxGeometry, type BufferGeometry, Shape, type Vector3 } from "three";
import { CAM_Y, camOutline, ENGINE as E, FULLY_OPEN, HEAD_TOP, pose, SPRING } from "./engine-math";
import { about, bar, coil, hole, join, type P3, paint, slabX, slabY, slabZ, turned, wrapCircles } from "./shapes";

const METAL = "#aeb8c9";
const CUT = "#53627f";
const DARK = "#3d4960";
const INTAKE = "#0ea5e9";
const EXHAUST = "#ef4444";
const RETAINER = "#334155";

/** Faces of the cut plane get their own colour, as in a section drawing. */
const section = (body: string, cut = CUT) => (p: Vector3, n: Vector3) => (n.z > 0.9 && Math.abs(p.z) < 0.002 ? cut : body);

const BACK = -0.17;
const PORT_Y = E.portY;
const PULLEY_Z: [number, number] = [-0.232, -0.2];
const REST = { valve: 0.874 } as const;

// ---------- still parts ----------

function block(): BufferGeometry {
  const wall = new Shape();
  wall.moveTo(-0.2, 0);
  wall.lineTo(-E.bore, 0);
  wall.absarc(0, 0, E.bore, Math.PI, 0, true);
  wall.lineTo(0.2, 0);
  wall.lineTo(0.2, -BACK);
  wall.lineTo(-0.2, -BACK);
  wall.closePath();
  const cylinder = slabY(wall, 0.36, E.roof);

  const cavity = 0.182;
  const casing = new Shape();
  const lip = Math.asin((0.36 - E.crankY) / cavity);
  casing.moveTo(-0.24, 0.36);
  casing.lineTo(-0.24, 0.03);
  casing.quadraticCurveTo(-0.24, 0, -0.21, 0);
  casing.lineTo(0.21, 0);
  casing.quadraticCurveTo(0.24, 0, 0.24, 0.03);
  casing.lineTo(0.24, 0.36);
  casing.lineTo(cavity * Math.cos(lip), 0.36);
  casing.absarc(0, E.crankY, cavity, lip, Math.PI - lip, true);
  casing.closePath();
  const plate = new BoxGeometry(0.48, 0.36, 0.02).translate(0, 0.18, BACK + 0.01);
  return join(paint(cylinder, section(METAL)), paint(slabZ(casing, BACK + 0.02, 0), section(METAL)), paint(plate, "#97a3b8"));
}

/** The passage in the head from the valve seat (at the bottom) round to the side. `s` = -1 left, +1 right. */
function passage(s: -1 | 1): Shape {
  const p = new Shape();
  p.moveTo(s * 0.11, E.roof);
  p.lineTo(s * 0.11, 0.802);
  p.quadraticCurveTo(s * 0.112, 0.825, s * 0.14, 0.825);
  p.lineTo(s * 0.2, 0.825);
  p.lineTo(s * 0.2, 0.885);
  p.lineTo(s * 0.1, 0.885);
  p.quadraticCurveTo(s * 0.03, 0.882, s * 0.03, 0.82);
  p.lineTo(s * 0.03, E.roof);
  p.closePath();
  return p;
}

function head(): BufferGeometry {
  const corner = (s: -1 | 1) => {
    const p = new Shape();
    p.moveTo(s * 0.2, E.roof);
    p.lineTo(s * 0.11, E.roof);
    p.lineTo(s * 0.11, 0.802);
    p.quadraticCurveTo(s * 0.112, 0.825, s * 0.14, 0.825);
    p.lineTo(s * 0.2, 0.825);
    p.closePath();
    return p;
  };
  const middle = new Shape();
  middle.moveTo(-0.2, HEAD_TOP);
  middle.lineTo(-0.2, 0.885);
  middle.lineTo(-0.1, 0.885);
  middle.quadraticCurveTo(-0.03, 0.882, -0.03, 0.82);
  middle.lineTo(-0.03, E.roof);
  middle.lineTo(0.03, E.roof);
  middle.lineTo(0.03, 0.82);
  middle.quadraticCurveTo(0.03, 0.882, 0.1, 0.885);
  middle.lineTo(0.2, 0.885);
  middle.lineTo(0.2, HEAD_TOP);
  middle.closePath();
  const front = -0.05;
  const body = "#8593ab";
  const posts = [-E.valveX, E.valveX].map((x) => paint(new BoxGeometry(0.05, CAM_Y - HEAD_TOP + 0.012, 0.022).translate(x, (CAM_Y + HEAD_TOP + 0.012) / 2, -0.095), body));
  return join(
    ...[corner(-1), corner(1), middle].map((s) => paint(slabZ(s, front, 0), section(body))),
    paint(new BoxGeometry(0.4, HEAD_TOP - E.roof, front - BACK).translate(0, (HEAD_TOP + E.roof) / 2, (front + BACK) / 2), body),
    ...posts,
  );
}

function port(s: -1 | 1, tint: string): BufferGeometry {
  // Half a pipe, open towards the viewer, then the lining of the passage inside the head.
  const wall = new Shape();
  wall.absarc(0, PORT_Y, 0.04, -Math.PI / 2, Math.PI / 2, false);
  wall.absarc(0, PORT_Y, 0.031, Math.PI / 2, -Math.PI / 2, true);
  wall.closePath();
  const flange = new Shape();
  flange.moveTo(0, 0.8);
  flange.lineTo(0.055, 0.8);
  flange.lineTo(0.055, 0.91);
  flange.lineTo(0, 0.91);
  flange.lineTo(0, 0.886);
  flange.absarc(0, PORT_Y, 0.031, Math.PI / 2, -Math.PI / 2, true);
  flange.closePath();
  const run = (shape: Shape, a: number, b: number) => (s < 0 ? slabX(shape, -b, -a) : slabX(shape, a, b));
  return join(
    paint(run(wall, 0.2, 0.44), section(tint, DARK)),
    paint(run(flange, 0.2, 0.212), section(tint, DARK)),
    paint(slabZ(passage(s), -0.05, -0.046), tint),
  );
}

function plug(): BufferGeometry {
  const strap = new Shape();
  strap.moveTo(0.013, 0.775);
  strap.lineTo(0.013, 0.752);
  strap.lineTo(-0.003, 0.752);
  strap.lineTo(-0.003, 0.7555);
  strap.lineTo(0.0095, 0.7555);
  strap.lineTo(0.0095, 0.775);
  strap.closePath();
  return join(
    paint(turned([[0, 0.772], [0.0135, 0.772], [0.0135, HEAD_TOP]]), "#8c97a9"),
    paint(turned([[0, HEAD_TOP - 0.002], [0.021, HEAD_TOP - 0.002], [0.021, 0.944], [0.012, 0.947]], 6), "#64748b"),
    paint(turned([[0.0115, 0.944], [0.0115, 0.985], [0.009, 0.99], [0.009, 1.0], [0.0115, 1.004], [0.008, 1.04], [0, 1.04]]), "#f8fafc"),
    paint(turned([[0.005, 1.038], [0.005, 1.062], [0, 1.063]]), "#475569"),
    paint(turned([[0, 0.7605], [0.0035, 0.7605], [0.0035, 0.775]]), "#475569"),
    paint(slabZ(strap, -0.004, 0.004), "#475569"),
  );
}

function belt(): BufferGeometry {
  const wheels = (extra: number) => [
    { x: 0, y: E.crankY, r: 0.03 + extra },
    { x: -E.valveX, y: CAM_Y, r: 0.06 + extra },
    { x: E.valveX, y: CAM_Y, r: 0.06 + extra },
  ];
  const band = new Shape(wrapCircles(wheels(0.007)));
  band.holes.push(new Shape(wrapCircles(wheels(0.0005))));
  return slabZ(band, PULLEY_Z[0] + 0.004, PULLEY_Z[1] - 0.004);
}

// ---------- moving parts ----------

function pulley(x: number, y: number, r: number): BufferGeometry {
  const disc = new Shape();
  disc.absarc(x, y, r, 0, Math.PI * 2, false);
  const n = r > 0.04 ? 5 : 3;
  for (let i = 0; i < n; i++) disc.holes.push(hole(x + r * 0.6 * Math.cos((i / n) * 2 * Math.PI), y + r * 0.6 * Math.sin((i / n) * 2 * Math.PI), r * 0.22));
  return slabZ(disc, ...PULLEY_Z, r > 0.04 ? 16 : 12);
}

function piston(): BufferGeometry {
  const y = pose(0).pistonY;
  const half = (outer: number, inner: number) => {
    const s = new Shape();
    s.moveTo(outer, 0);
    s.absarc(0, 0, outer, 0, Math.PI, false);
    if (inner > 0) {
      s.lineTo(-inner, 0);
      s.absarc(0, 0, inner, Math.PI, 0, true);
    }
    s.closePath();
    return s;
  };
  const r = E.bore - 0.0025;
  const face = section("#e8ecf3", "#8b98ae");
  return join(
    paint(slabY(half(r, 0), y + 0.022, y + E.crown), face),
    paint(slabY(half(r, r - 0.02), y - E.skirt, y + 0.022), face),
    ...[0.047, 0.036].map((d) => paint(slabY(half(E.bore - 0.0005, r - 0.008), y + d - 0.0025, y + d + 0.0025), DARK)),
    // The pin the rod hangs on; it runs through the wall of the piston.
    paint(bar("z", 0.0168, -r + 0.012, 0.026, [0, y]), "#475569"),
  );
}

function rod(): BufferGeometry {
  const { pin, pistonY } = pose(0);
  const big = 0.052;
  const small = 0.036;
  const s = new Shape();
  const y0 = pin[1];
  const y1 = pistonY;
  // Round the big eye, up one side of the shank, round the small eye, down the other side.
  s.absarc(0, y0, big, Math.PI / 2 + 0.52, Math.PI / 2 - 0.52, false);
  s.lineTo(0.0165, y1 - 0.05);
  s.absarc(0, y1, small, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6, false);
  s.lineTo(-0.0165, y1 - 0.05);
  s.closePath();
  s.holes.push(hole(0, y0, 0.029), hole(0, y1, 0.0172));
  const groove = new Shape();
  groove.moveTo(-0.0125, y0 + 0.075);
  groove.lineTo(0.0125, y0 + 0.075);
  groove.lineTo(0.0075, y1 - 0.055);
  groove.lineTo(-0.0075, y1 - 0.055);
  groove.closePath();
  return join(paint(slabZ(s, -0.018, 0.018), "#f5b83d"), paint(slabZ(groove, 0.018, 0.0186), "#c98a12"));
}

function crank(): BufferGeometry {
  const y = E.crankY;
  const t = E.throw;
  const web = new Shape();
  const from = -Math.PI * 0.86;
  const to = -Math.PI * 0.14;
  web.moveTo(0.16 * Math.cos(from), y + 0.16 * Math.sin(from));
  web.absarc(0, y, 0.16, from, to, false);
  web.lineTo(0.047, y + t);
  web.absarc(0, y + t, 0.047, 0, Math.PI, false);
  web.closePath();
  return join(
    paint(slabZ(web, -0.064, -0.026), "#5b6b86"),
    paint(bar("z", 0.028, -0.03, 0.03, [0, y + t]), "#334155"),
    paint(bar("z", 0.034, 0.024, 0.031, [0, y + t]), "#1e293b"),
    paint(bar("z", 0.036, BACK, -0.06, [0, y]), "#475569"),
    paint(bar("z", 0.013, PULLEY_Z[0], BACK, [0, y]), "#475569"),
    paint(bar("z", 0.046, -0.026, -0.018, [0, y]), "#334155"),
    paint(pulley(0, y, 0.03), DARK),
  );
}

function valve(s: -1 | 1, tint: string): BufferGeometry {
  const top = E.stemTop;
  const r = E.tipR;
  // The tip is a dome: whichever way the cam's flank leans, it rolls over the dome and never digs into a corner.
  const dome = [0, 1, 2, 3, 4, 5].map((i): [number, number] => [r * Math.cos((i / 5) * (Math.PI / 2)), top - r + r * Math.sin((i / 5) * (Math.PI / 2))]);
  dome[5][0] = 0;
  const profile: [number, number][] = [[0, 0.763], [E.valveHead, 0.763], [E.valveHead, 0.768], [0.03, 0.776], [0.013, 0.789], [r, 0.812], ...dome];
  const { r: wide, down, thick } = E.retainer;
  const x = s * E.valveX;
  return join(
    paint(turned(profile), tint).translate(x, 0, 0),
    paint(turned([[r, top - down - thick], [wide, top - down - thick], [wide, top - down], [r, top - down + 0.002]]), RETAINER).translate(x, 0, 0),
  );
}

function cam(s: -1 | 1, open: number, tint: string): BufferGeometry {
  const x = s * E.valveX;
  const nose = -90 + open / 2;
  const lobe = new Shape();
  camOutline(nose).forEach(([px, py], i) => (i ? lobe.lineTo(x + px, CAM_Y + py) : lobe.moveTo(x + px, CAM_Y + py)));
  lobe.closePath();
  return join(paint(slabZ(lobe, -0.014, 0.014), tint), paint(bar("z", 0.011, PULLEY_Z[0], 0.024, [x, CAM_Y]), "#475569"), paint(pulley(x, CAM_Y, 0.06), DARK));
}

/** One unit tall; the rig stretches it from the piston to the roof. */
function gas(): BufferGeometry {
  const s = new Shape();
  s.absarc(0, 0, E.bore - 0.001, 0, Math.PI, false);
  s.closePath();
  return slabY(s, 0, 1);
}

const VALVE: Record<"in" | "ex", P3> = { in: [-E.valveX, REST.valve, 0], ex: [E.valveX, REST.valve, 0] };
const start = pose(0);

/** Where each moving part's own origin sits; the scene file uses the same places (checked in tests/engine.test.ts). */
export const ORIGINS: Record<string, P3> = {
  valve_in: VALVE.in,
  valve_ex: VALVE.ex,
  spring_in: [-E.valveX, SPRING.base + SPRING.rest / 2, 0],
  spring_ex: [E.valveX, SPRING.base + SPRING.rest / 2, 0],
  cam_in: [-E.valveX, CAM_Y, 0],
  cam_ex: [E.valveX, CAM_Y, 0],
  crank: [0, E.crankY, 0],
  rod: [0, (start.pin[1] + start.pistonY) / 2, 0],
  piston: [0, start.pistonY, 0],
};

const still = (g: BufferGeometry, pos: P3) => about(pos, g);
export const POSITIONS: Record<string, P3> = {
  ...ORIGINS,
  block: [0, 0.385, -0.085],
  head: [0, 0.8425, -0.085],
  intake_port: [-0.32, PORT_Y, -0.02],
  exhaust_port: [0.32, PORT_Y, -0.02],
  spark: [0, 0.91, 0],
  belt: [0, 0.64, -0.216],
  gas: [0, 0.75, 0],
};

export const engineShapes: Record<string, () => BufferGeometry> = {
  block: () => still(block(), POSITIONS.block),
  head: () => still(head(), POSITIONS.head),
  intake_port: () => still(port(-1, INTAKE), POSITIONS.intake_port),
  exhaust_port: () => still(port(1, EXHAUST), POSITIONS.exhaust_port),
  spark: () => still(plug(), POSITIONS.spark),
  belt: () => still(belt(), POSITIONS.belt),
  gas,
  piston: () => still(piston(), ORIGINS.piston),
  rod: () => still(rod(), ORIGINS.rod),
  crank: () => still(crank(), ORIGINS.crank),
  valve_in: () => still(valve(-1, INTAKE), ORIGINS.valve_in),
  valve_ex: () => still(valve(1, EXHAUST), ORIGINS.valve_ex),
  spring_in: () => still(coil(-E.valveX, 0, SPRING.base, SPRING.base + SPRING.rest, 0.0155, 0.0021, 4.5), ORIGINS.spring_in),
  spring_ex: () => still(coil(E.valveX, 0, SPRING.base, SPRING.base + SPRING.rest, 0.0155, 0.0021, 4.5), ORIGINS.spring_ex),
  cam_in: () => still(cam(-1, FULLY_OPEN.intake, "#0b6fa4"), ORIGINS.cam_in),
  cam_ex: () => still(cam(1, FULLY_OPEN.exhaust, "#b4232a"), ORIGINS.cam_ex),
};
