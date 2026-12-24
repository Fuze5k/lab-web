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
  /** What a frame took before the last change; 0: nothing changed yet. */
  private last = 0;
  private smooth = 0;
  private stopped = false;

  constructor(private readonly set: (level: number) => void) {}

  stop() {
    this.stopped = true;
  }

  /** Call with the milliseconds since the frame before. */
  frame(gap: number) {
    // A tab that was hidden says nothing about speed.
    if (this.stopped || gap > 2000) return;
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.gaps.push(gap);
    const total = this.gaps.reduce((a, b) => a + b, 0);
    if (this.gaps.length < 4 || (total < 900 && this.gaps.length < 45)) return;
    const typical = [...this.gaps].sort((a, b) => a - b)[Math.floor(this.gaps.length / 2)];
    this.gaps = [];
    if (this.last && typical > this.last * 0.88) {
      // Drawing less did not help, so the picture is not what is slow (a screen that shows 30 frames a second, for one).
      this.change(this.level - 1);
      this.stopped = true;
    } else if (typical > SLOW && this.level < QUALITY.length - 1) {
      this.last = typical;
      this.change(this.level + 1);
    } else {
      this.last = 0;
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
