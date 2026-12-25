import type { Group, Mesh } from "three";
import type { Flow } from "../core/scene";
import type { Drawn } from "../viewer/drawn";
import type { Direction } from "../viewer/framing";

export type P3 = [number, number, number];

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
  /**
   * For a part that wraps others and is cut open towards the front (+z): turned further than this many degrees away from
   * the front, it becomes glass, so that what the step is about stays in sight.
   */
  glassFrom?: number;
  /** The first step (counted from 0) in which the part is there at all. */
  from?: number;
  /** false: not there either while the whole thing is at work, before the steps. */
  inWhole?: boolean;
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
  /** Nothing moves in this step: "play" then means the next one. */
  resting(): boolean;
  /** The step whose text fits this place on the bar, coming from the step the page is on. */
  stepAt(position: number, step: number): number;
  /** One short line about this instant. */
  status(): string;
}

/**
 * "glide": continue from where the machine is. "jump": go to the step at once. "still": a telling instant, for a picture.
 * "hand": the visitor turned the machine to this step; leave it where it is.
 */
export type Arrival = "glide" | "jump" | "still" | "hand";

/** Moves a machine's parts from one number, so that linked parts cannot drift apart. */
export interface Rig {
  /** Parts the rig places itself; the viewer leaves their position, rotation and scale alone. */
  driven: ReadonlySet<string>;
  /** `step` counts from 0; WHOLE: everything at work without a stop. */
  setStep(step: number, arrival: Arrival): void;
  update(dt: number): void;
  /** Poses that together cover everything the machine sweeps through; used for framing and in tests. */
  poses: number;
  pose(i: number): void;
  /** The only paths to show at this moment, when they take turns; null: all that belong to the step. */
  flowsNow?(): ReadonlySet<string> | null;
  timeline?: Timeline;
  /** Set by the viewer: called just before the machine jumps to another place, so that the old picture can fade out. */
  onCut?: () => void;
  dispose(): void;
}

/** A word written in the model, always facing the visitor. */
export interface Label {
  text: string;
  at: P3;
  color: string;
  /** Height of the letters in scene units. */
  size: number;
  /** The first step (counted from 0) in which it is there; it is always there while the whole thing is at work. */
  from?: number;
}

/** How a bundled scene is drawn beyond what its file says. */
export interface SceneModel {
  view?: Direction;
  finish?: Record<string, Finish>;
  labels?: Label[];
  /** Paths beyond the ones in the scene file, with the steps (counted from 0) that show them. */
  flows?: { flow: Flow; steps: number[] }[];
  /** Size of the arrowheads on the paths: 1 (default), more where they ride on pipes. */
  arrows?: number;
  rig?: (parts: Map<string, Mesh>, extras: Group) => Rig;
}

/** The drawn shape of each part, around the part's own position. A part without one is the plain shape named in its scene file. */
export type Shapes = Record<string, Drawn>;
