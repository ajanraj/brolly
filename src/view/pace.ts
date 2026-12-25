/** A frame this late has missed its turn on a 60 Hz screen, and work this long is about to make it miss one. */
const LATE_MS = 20;
const HEAVY_MS = 14;
/** The usual frame of so long a stretch counts, so a single stall does not. */
const STRETCH_MS = 1000;
/** Longer than this between two frames is a pause, not a slow phone. */
const PAUSE_MS = 500;
/** Going down has to bring frames at least this much sooner. */
const SOONER = 0.9;

const median = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;

/**
 * Decides when a phone cannot keep up and gets a plainer picture. It takes both signs together: frames come late, and the
 * game's own work is what fills the time. A phone that shows 30 frames a second to save power has the first without the second.
 * It only ever goes down, and what it has learned holds until the page is left. The one way back is when going down has
 * brought nothing: then something else holds the phone up, and it does not try again.
 */
export class Pace {
  /** How many steps down from the full picture. */
  step = 0;
  private gaps: number[] = [];
  private works: number[] = [];
  private spentMs = 0;
  /** Where the present way down began, and how far apart frames were there. */
  private from: { step: number; gapMs: number } | null = null;
  private done = false;

  /** Call it with every frame: the time since the last one, how much of that the game was at work, and the most steps there are. Returns whether `step` has changed. */
  frame(gapMs: number, workMs: number, most: number): boolean {
    if (this.done) return false;
    if (gapMs > PAUSE_MS) {
      this.begin();
      return false;
    }
    this.gaps.push(gapMs);
    this.works.push(workMs);
    this.spentMs += gapMs;
    if (this.spentMs < STRETCH_MS) return false;
    const [gap, work] = [median(this.gaps), median(this.works)];
    this.begin();
    if (gap > LATE_MS && work > HEAVY_MS && this.step < most) {
      this.from ??= { step: this.step, gapMs: gap };
      this.step++;
      return true;
    }
    const { from } = this;
    this.from = null;
    if (!from || gap < from.gapMs * SOONER) return false;
    this.step = from.step;
    this.done = true;
    return true;
  }

  private begin(): void {
    this.gaps = [];
    this.works = [];
    this.spentMs = 0;
  }
}
