export const SCHEMA = "conceptlab/1";

export type Vec3 = [number, number, number];
export type Shape = "box" | "sphere" | "cylinder" | "cone";

export interface Anim {
  type: "spin" | "pulse" | "bob";
  axis?: "x" | "y" | "z";
  speed: number;
}

export interface Part {
  id: string;
  name: string;
  shape: Shape;
  pos: Vec3;
  size: Vec3;
  color: string;
  rot?: Vec3;
  opacity?: number;
  info: string;
  anim?: Anim;
}

export interface Flow {
  id: string;
  label: string;
  color: string;
  points: Vec3[];
  speed: number;
  dots?: number;
}

export interface Step {
  title: string;
  text: string;
  highlight?: string[];
  flows?: string[];
  moves?: { part: string; pos: Vec3 }[];
}

export interface Scene {
  schema: typeof SCHEMA;
  id: string;
  title: string;
  summary: string;
  parts: Part[];
  flows?: Flow[];
  steps: Step[];
}

export interface Issue {
  code: string;
  path: string;
  message: string;
}
