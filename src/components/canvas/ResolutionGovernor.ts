/**
 * Adaptive sharpness, measured in rendered pixels per CSS pixel.
 *
 *  - At rest the stage draws ONE frame at the still ratio (super-sampled on ordinary
 *    screens) and leaves it up, so a machine you are looking at is always crisp.
 *  - In motion the ratio climbs while frames are on time and steps back when they are
 *    not. A level that proved too slow is retried later, with growing pauses, so a
 *    heavy scene never leaves the rest of the page soft.
 *  - Every scene is judged on its own: what one scene could not afford says nothing
 *    about the next.
 *  - It never goes below one rendered pixel per CSS pixel. If stepping down does not
 *    make frames faster, the machine is CPU-bound and the sharper level is restored.
 *  - A change of size is not free: on a small laptop it holds the page up for a tenth of a
 *    second. So the ratio only climbs while nobody scrolls (`quiet`), where a pause goes
 *    unnoticed. Steps down happen at once, because slow frames are the worse evil.
 *  - With `pace` 2 it judges a stage that only draws every second frame: there is twice the
 *    time for each, so the ladder has one more step.
 */
const LADDER = [1, 1.25, 1.5, 1.75, 2] as const;
/** Judge after this many frames, or sooner when they are slow. */
const WINDOW = 36;
const WINDOW_MS = 640;
const FAST_MS = 18.2; // on time at 60 Hz
const SLOW_MS = 22.5;
const MIN_GAIN = 0.96;
const FIRST_PAUSE_MS = 6000;

/** Upper bounds on rendered pixels, so 4K screens do not ask for 16 K frames. */
const MOVING_PIXELS = 5.2e6;
const STILL_PIXELS = 9.4e6;

const capped = (ratio: number, cssPixels: number, budget: number) => Math.max(1, Math.min(ratio, Math.sqrt(budget / Math.max(1, cssPixels))));

export class ResolutionGovernor {
  private readonly top: number;
  private level: number;
  private ceiling: number;
  private retryAt = 0;
  private pause = FIRST_PAUSE_MS;
  private sceneKey = '';
  private floorUntil = 0;
  private before = 0;
  private fastWindows = 0;
  /** The last step down did not help and is taken back at the next quiet moment. */
  private owed = false;
  private last = 0;
  private skip = 0;
  private elapsed = 0;
  private readonly samples: number[] = [];

  constructor(private readonly pace: 1 | 2 = 1) {
    this.top = LADDER.length - (pace === 2 ? 1 : 2);
    this.ceiling = this.top;
    // Start near the screen's own density (phones: 1.5) and let the frame times decide.
    const native = window.devicePixelRatio || 1;
    this.level = pace === 2 ? this.top - 1 : native >= 1.5 ? 2 : native >= 1.2 ? 1 : 0;
  }

  moving(cssPixels: number): number {
    return capped(LADDER[this.level], cssPixels, MOVING_PIXELS * this.pace);
  }

  still(cssPixels: number): number {
    return capped(Math.max(2, Math.min(window.devicePixelRatio || 1, 2.5)), cssPixels, STILL_PIXELS);
  }

  /** Forget the verdicts of the previous scene. */
  enter(sceneKey: string): void {
    if (sceneKey === this.sceneKey) return;
    this.sceneKey = sceneKey;
    this.ceiling = this.top;
    this.pause = FIRST_PAUSE_MS;
    this.floorUntil = 0;
    this.before = 0;
    this.owed = false;
    this.clear();
  }

  /** The frame after a still one is not a fair sample: its buffers were resized. */
  rest(): void {
    this.clear();
    this.skip = 4;
  }

  /** Call once per drawn frame while something is moving. `quiet`: but nobody scrolls. */
  tick(now: number, quiet: boolean): void {
    const dt = now - this.last;
    this.last = now;
    // Gaps are sleeps or one-off hitches (product switch, tab change), not frame time.
    if (dt > 160) {
      this.clear();
      return;
    }
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.elapsed += dt;
    const n = this.samples.push(dt);
    if (n < WINDOW && (this.elapsed < WINDOW_MS || n < 8)) return;

    const mean = this.elapsed / n;
    this.samples.sort((a, b) => a - b);
    const median = this.samples[n >> 1];
    const late = this.samples[Math.floor(n * 0.88)];
    this.clear();
    if (now > this.retryAt) this.ceiling = this.top;
    if (this.owed && quiet) {
      this.owed = false;
      this.to(this.level + 1);
      return;
    }

    if (this.before > 0) {
      const helped = mean < this.before * MIN_GAIN;
      this.before = 0;
      if (!helped) {
        this.floorUntil = now + 20000;
        this.owed = true;
        return;
      }
    }

    const slow = median > SLOW_MS * this.pace || late > 28 * this.pace;
    if (slow) {
      this.fastWindows = 0;
      if (this.level === 0 || now < this.floorUntil) return;
      this.ceiling = this.level - 1;
      this.retryAt = now + this.pause;
      this.pause = Math.min(this.pause * 2, 60000);
      this.before = mean;
      this.to(this.level - (median > 31 * this.pace ? 2 : 1));
      return;
    }
    if (median <= FAST_MS * this.pace && ++this.fastWindows >= 2 && this.level < this.ceiling && quiet) {
      this.fastWindows = 0;
      this.to(this.level + 1);
    }
  }

  private clear(): void {
    this.samples.length = 0;
    this.elapsed = 0;
  }

  private to(level: number): void {
    this.level = Math.min(this.top, Math.max(0, level));
    this.skip = 5; // let the resize settle before judging it
  }
}
