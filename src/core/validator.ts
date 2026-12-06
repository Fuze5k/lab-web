// Port of tools/validate.py from github.com/Fuze5k/concept-lab (MIT). Rules: spec/FORMAT.md.
// Same 24 broken-scene fixtures (tests/invalid) must be rejected with the code in their file name.
import { SCHEMA, type Issue } from "./scene";

const SHAPES = new Set(["box", "sphere", "cylinder", "cone"]);
const ANIMS = new Set(["spin", "pulse", "bob"]);
const AXES = new Set(["x", "y", "z"]);
const ID_SCENE = /^[a-z][a-z0-9-]{0,39}$/;
const ID_PART = /^[a-z][a-z0-9_]{0,31}$/;
const COLOR = /^#[0-9A-Fa-f]{6}$/;
const RANGES: [number, number][] = [
  [-0.6, 0.6],
  [-0.05, 1.1],
  [-0.6, 0.6],
];

const ROOT_KEYS = new Set(["schema", "id", "title", "summary", "parts", "flows", "steps"]);
const PART_KEYS = new Set(["id", "name", "shape", "pos", "size", "color", "rot", "opacity", "info", "anim"]);
const ANIM_KEYS = new Set(["type", "axis", "speed"]);
const FLOW_KEYS = new Set(["id", "label", "color", "points", "speed", "dots"]);
const STEP_KEYS = new Set(["title", "text", "highlight", "flows", "moves"]);
const MOVE_KEYS = new Set(["part", "pos"]);

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (o: Obj, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const vec3 = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every(num);
const cpLen = (s: string) => [...s].length;
const text = (v: unknown, lo: number, hi: number): v is string =>
  typeof v === "string" && cpLen(v.trim()) >= lo && cpLen(v) <= hi;
const str = (v: unknown): v is string => typeof v === "string";

class Issues extends Array<Issue> {
  add(code: string, path: string, message: string) {
    this.push({ code, path, message });
  }
}

function checkKeys(o: Obj, allowed: Set<string>, path: string, errs: Issues) {
  for (const k of Object.keys(o)) if (!allowed.has(k)) errs.add("unknown_key", path, `unknown key '${k}'`);
}

const fmt = (n: number) => n.toFixed(3);

function inBounds(pos: number[], half: number[], errs: Issues, path: string, what: string) {
  for (let i = 0; i < 3; i++) {
    const [lo, hi] = RANGES[i];
    if (pos[i] - half[i] < lo - 1e-9 || pos[i] + half[i] > hi + 1e-9) {
      errs.add(
        "out_of_bounds",
        path,
        `${what} leaves the model space on ${"xyz"[i]}: ${fmt(pos[i] - half[i])}..${fmt(pos[i] + half[i])}, allowed ${lo}..${hi}`,
      );
      return;
    }
  }
}

function halfExtents(size: number[], rot: unknown): number[] {
  const rotated = vec3(rot) && rot.some((r) => Math.abs(r) > 1e-9);
  return rotated ? [Math.max(...size) / 2, Math.max(...size) / 2, Math.max(...size) / 2] : size.map((s) => s / 2);
}

export function validate(doc: unknown): Issue[] {
  const errs = new Issues();
  if (!isObj(doc)) {
    errs.add("bad_type", "$", "root must be an object");
    return [...errs];
  }
  checkKeys(doc, ROOT_KEYS, "$", errs);
  if (doc.schema !== SCHEMA) errs.add("bad_schema", "$.schema", `must be '${SCHEMA}'`);
  if (!(str(doc.id) && ID_SCENE.test(doc.id))) errs.add("bad_id", "$.id", "id must match ^[a-z][a-z0-9-]{0,39}$");
  if (!text(doc.title, 1, 60)) errs.add("bad_text", "$.title", "title must be 1-60 characters");
  if (!text(doc.summary, 1, 200)) errs.add("bad_text", "$.summary", "summary must be 1-200 characters");

  let parts: unknown[] = [];
  let flows: unknown[] = [];
  let steps: unknown[] = [];
  if (!Array.isArray(doc.parts) || doc.parts.length < 3 || doc.parts.length > 40) {
    errs.add("bad_count", "$.parts", "parts must be a list of 3-40");
  } else parts = doc.parts;
  const rawFlows = has(doc, "flows") ? doc.flows : [];
  if (!Array.isArray(rawFlows) || rawFlows.length > 8) {
    errs.add("bad_count", "$.flows", "flows must be a list of at most 8");
  } else flows = rawFlows;
  if (!Array.isArray(doc.steps) || doc.steps.length < 3 || doc.steps.length > 8) {
    errs.add("bad_count", "$.steps", "steps must be a list of 3-8");
  } else steps = doc.steps;

  const partIds = new Set<string>();
  const partById = new Map<string, Obj>();
  parts.forEach((p, i) => {
    const path = `$.parts[${i}]`;
    if (!isObj(p)) {
      errs.add("bad_type", path, "part must be an object");
      return;
    }
    checkKeys(p, PART_KEYS, path, errs);
    const pid = p.id;
    if (!(str(pid) && ID_PART.test(pid))) errs.add("bad_id", `${path}.id`, "id must match ^[a-z][a-z0-9_]{0,31}$");
    else if (partIds.has(pid)) errs.add("duplicate_id", `${path}.id`, `duplicate part id '${pid}'`);
    else {
      partIds.add(pid);
      partById.set(pid, p);
    }
    if (!text(p.name, 1, 40)) errs.add("bad_text", `${path}.name`, "name must be 1-40 characters");
    if (!text(p.info, 1, 240)) errs.add("bad_text", `${path}.info`, "info must be 1-240 characters");
    if (!(str(p.shape) && SHAPES.has(p.shape)))
      errs.add("bad_shape", `${path}.shape`, `shape must be one of ${[...SHAPES].sort().join(", ")}`);
    if (!(str(p.color) && COLOR.test(p.color))) errs.add("bad_color", `${path}.color`, "color must be #RRGGBB");
    if (has(p, "opacity") && !(num(p.opacity) && p.opacity >= 0.15 && p.opacity <= 1))
      errs.add("bad_number", `${path}.opacity`, "opacity must be 0.15-1");
    const sizeOk = vec3(p.size) && p.size.every((s) => s >= 0.005 && s <= 1.2);
    if (!sizeOk) errs.add("bad_size", `${path}.size`, "size must be 3 numbers, each 0.005-1.2");
    const posOk = vec3(p.pos);
    if (!posOk) errs.add("bad_vector", `${path}.pos`, "pos must be 3 numbers");
    let rot: unknown = p.rot;
    if (rot !== undefined && rot !== null && !vec3(rot)) {
      errs.add("bad_vector", `${path}.rot`, "rot must be 3 numbers");
      rot = undefined;
    }
    if (sizeOk && posOk) inBounds(p.pos as number[], halfExtents(p.size as number[], rot), errs, path, "part");
    const a = p.anim;
    if (a !== undefined && a !== null) {
      if (!isObj(a)) errs.add("bad_type", `${path}.anim`, "anim must be an object");
      else {
        checkKeys(a, ANIM_KEYS, `${path}.anim`, errs);
        if (!(str(a.type) && ANIMS.has(a.type)))
          errs.add("bad_anim", `${path}.anim.type`, `type must be one of ${[...ANIMS].sort().join(", ")}`);
        if (has(a, "axis") && !(str(a.axis) && AXES.has(a.axis)))
          errs.add("bad_anim", `${path}.anim.axis`, "axis must be x, y or z");
        if (!(num(a.speed) && a.speed >= 0.05 && a.speed <= 2))
          errs.add("bad_anim", `${path}.anim.speed`, "speed must be 0.05-2");
      }
    }
  });

  const flowIds = new Set<string>();
  flows.forEach((f, i) => {
    const path = `$.flows[${i}]`;
    if (!isObj(f)) {
      errs.add("bad_type", path, "flow must be an object");
      return;
    }
    checkKeys(f, FLOW_KEYS, path, errs);
    const fid = f.id;
    if (!(str(fid) && ID_PART.test(fid))) errs.add("bad_id", `${path}.id`, "id must match ^[a-z][a-z0-9_]{0,31}$");
    else if (flowIds.has(fid)) errs.add("duplicate_id", `${path}.id`, `duplicate flow id '${fid}'`);
    else flowIds.add(fid);
    if (!text(f.label, 1, 40)) errs.add("bad_text", `${path}.label`, "label must be 1-40 characters");
    if (!(str(f.color) && COLOR.test(f.color))) errs.add("bad_color", `${path}.color`, "color must be #RRGGBB");
    if (!(num(f.speed) && f.speed >= 0.05 && f.speed <= 1)) errs.add("bad_number", `${path}.speed`, "speed must be 0.05-1");
    if (has(f, "dots") && !(typeof f.dots === "number" && Number.isInteger(f.dots) && f.dots >= 1 && f.dots <= 12))
      errs.add("bad_number", `${path}.dots`, "dots must be an integer 1-12");
    const pts = f.points;
    if (!(Array.isArray(pts) && pts.length >= 2 && pts.length <= 16 && pts.every(vec3)))
      errs.add("bad_vector", `${path}.points`, "points must be 2-16 positions of 3 numbers");
    else (pts as number[][]).forEach((q, j) => inBounds(q, [0, 0, 0], errs, `${path}.points[${j}]`, "flow point"));
  });

  steps.forEach((s, i) => {
    const path = `$.steps[${i}]`;
    if (!isObj(s)) {
      errs.add("bad_type", path, "step must be an object");
      return;
    }
    checkKeys(s, STEP_KEYS, path, errs);
    if (!text(s.title, 1, 48)) errs.add("bad_text", `${path}.title`, "title must be 1-48 characters");
    if (!text(s.text, 1, 280)) errs.add("bad_text", `${path}.text`, "text must be 1-280 characters");
    for (const [key, known] of [
      ["highlight", partIds],
      ["flows", flowIds],
    ] as const) {
      const refs = has(s, key) ? s[key] : [];
      if (!(Array.isArray(refs) && refs.every(str))) {
        errs.add("bad_type", `${path}.${key}`, `${key} must be a list of ids`);
        continue;
      }
      for (const r of refs as string[]) if (!known.has(r)) errs.add("unknown_ref", `${path}.${key}`, `unknown id '${r}'`);
    }
    let moves: unknown[] = [];
    const rawMoves = has(s, "moves") ? s.moves : [];
    if (!Array.isArray(rawMoves)) errs.add("bad_type", `${path}.moves`, "moves must be a list");
    else moves = rawMoves;
    moves.forEach((m, j) => {
      const mp = `${path}.moves[${j}]`;
      if (!isObj(m)) {
        errs.add("bad_type", mp, "move must be an object");
        return;
      }
      checkKeys(m, MOVE_KEYS, mp, errs);
      if (!(str(m.part) && partIds.has(m.part))) errs.add("unknown_ref", `${mp}.part`, `unknown part '${String(m.part)}'`);
      if (!vec3(m.pos)) errs.add("bad_vector", `${mp}.pos`, "pos must be 3 numbers");
      else {
        const part = str(m.part) ? partById.get(m.part) : undefined;
        if (part && vec3(part.size)) inBounds(m.pos, halfExtents(part.size, part.rot), errs, mp, "moved part");
      }
    });
  });
  return [...errs];
}
