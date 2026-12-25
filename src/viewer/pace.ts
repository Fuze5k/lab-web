// Watches how long frames take and lowers the quality of the picture on a device that cannot keep up.

/** Points per CSS pixel (at most), side of the shadow map, and how many frames one shadow serves. */
export const QUALITY = [
  { pixels: 2, shadow: 2048, every: 1 },
  { pixels: 1.25, shadow: 1024, every: 2 },
  { pixels: 0.8, shadow: 512, every: 4 },
] as const;

/** A frame slower than this on average (40 frames a second) is too slow. */
const SLOW = 25;

export class Pace {
  level = 0;
  private gaps: number[] = [];
  /** Frames to leave out: the first ones, and those just after a change, are slow for other reasons. */
  private skip = 6;
  /** Level before the last change, and what a frame took there. */
  private before: { level: number; took: number } | null = null;
  private smooth = 0;
  private stopped = false;

  constructor(private readonly set: (level: number) => void) {}

  /** Keep this level from now on. */
  hold(level: number) {
    this.level = level;
    this.stopped = true;
  }

  /** The tab was hidden or shown: the next frames say nothing about speed. */
  rest() {
    this.gaps = [];
    this.skip = Math.max(this.skip, 3);
  }

  /** Call with the milliseconds since the frame before. */
  frame(gap: number) {
    if (this.stopped) return;
    if (this.skip > 0) {
      // On a very slow device six frames would take seconds: two are enough there.
      this.skip -= gap > 200 ? 3 : 1;
      return;
    }
    this.gaps.push(gap);
    const total = this.gaps.reduce((a, b) => a + b, 0);
    const n = this.gaps.length;
    if (!(n >= 45 || (n >= 4 && total >= 900) || (n >= 2 && total >= 2500))) return;
    const typical = [...this.gaps].sort((a, b) => a - b)[Math.floor(n / 2)];
    this.gaps = [];
    if (this.before && typical > this.before.took * 0.88) {
      // Drawing less did not help, so the picture is not what is slow (a screen that shows 30 frames a second, for one).
      this.change(this.before.level);
      this.stopped = true;
    } else if (typical > SLOW && this.level < QUALITY.length - 1) {
      this.before = { level: this.level, took: typical };
      // Far too slow: straight to the lowest.
      this.change(typical > 4 * SLOW ? QUALITY.length - 1 : this.level + 1);
    } else {
      this.before = null;
      // Fast enough five times in a row: stop watching.
      if (++this.smooth >= 5) this.stopped = true;
    }
  }

  private change(level: number) {
    this.level = level;
    this.skip = 3;
    this.smooth = 0;
    this.set(level);
  }
}
