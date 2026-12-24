import type { BufferGeometry, Group, Mesh } from "three";
import type { Direction } from "../viewer/framing";

/** How a part's surface looks. */
export interface Finish {
  metalness?: number;
  roughness?: number;
  /** How far the part steps back when a step is not about it: 1 (default) fully, 0 not at all. */
  fade?: number;
  /** false: no thin lines along sharp edges (round things have none, and looking for them takes time). */
  edges?: boolean;
  /** false: casts no shadow (a source of light, for one). */
  shadow?: boolean;
}

/** What a rig offers to the page: a bar the visitor can drag to turn the machine by hand. */
export interface Timeline {
  /** What dragging does, for screen readers and the tooltip. */
  label: string;
  segments: { label: string; /** A sign after the label, such as an arrow. */ mark?: string; color: string; /** Share of the bar. */ span: number }[];
  /** 0..1 */
  position(): number;
  seek(position: number): void;
  playing(): boolean;
  setPlaying(on: boolean): void;
  /** One short line about this instant. */
  status(): string;
}

/** "glide": continue from where the machine is. "jump": go to the step at once. "still": a telling instant, for a picture. */
export type Arrival = "glide" | "jump" | "still";

/** Moves a machine's parts from one number, so that linked parts cannot drift apart. */
export interface Rig {
  /** Parts the rig places itself; the viewer leaves their position, rotation and scale alone. */
  driven: ReadonlySet<string>;
  setStep(step: number, arrival: Arrival): void;
  update(dt: number): void;
  /** Poses that together cover everything the machine sweeps through; used for framing and in tests. */
  poses: number;
  pose(i: number): void;
  timeline?: Timeline;
  dispose(): void;
}

/** Real shapes for a bundled scene. Without one, parts are drawn as the primitives named in the scene file. */
export interface SceneModel {
  view?: Direction;
  /** Geometry in scene units around the part's own position (the part's `size` is then not used for drawing). */
  shapes?: Record<string, () => BufferGeometry>;
  finish?: Record<string, Finish>;
  rig?: (parts: Map<string, Mesh>, extras: Group) => Rig;
}
