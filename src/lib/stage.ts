import { sampleScalar, type ScalarTrack } from './tracks';

/** Camera of a studio picture: where it looks from, and where the machine stands in the picture. */
export interface StudioView {
  /** Degrees around the machine: 0 = from the front, 90 = its right side, −90 = its left side. */
  turn: number;
  /** Degrees above the horizon. */
  rise: number;
  fov: number;
  /** The point looked at, in metres from the machine's origin. */
  at: readonly [x: number, y: number, z: number];
  /** Place of that point in the picture, as shares of its width and height. */
  x: number;
  y: number;
  /** Size of one metre at that point, as a share of the picture's height. */
  metre: number;
}

/**
 * Render-on-demand switchboard between the DOM world (scroll, pointer, store) and
 * the WebGL stage. No React, no three.js: plain state that both sides can touch.
 *
 * The stage draws while something is changing and for a short settle time after, so
 * damped motion can finish. It then sleeps until the next `wake()`.
 */
export const stage = {
  /** Set by the WebGL stage once it can draw (shaders compiled, rig mounted). */
  invalidate: null as (() => void) | null,
  awakeUntil: 0,
  /** The stage is fully covered by Chapter 6's document; drawing would be wasted. */
  covered: false,
  /** The painted materials are compiled. Until then the machine stays a hologram. */
  painted: false,
  /** Number of always-moving things on stage (rotating beacon, telematics pulse). */
  ambient: 0,
  /** Camera position on the chapter axis where it differs from the machine's (front page). */
  cameraCf: null as number | null,
  // Only set by studio/ClipRecorder.tsx:
  /** A free camera in place of the choreographed one. */
  view: null as StudioView | null,
  /** Pixel ratio that overrules the resolution governor. */
  fixedRatio: 0,
  /** Drawings around the machine: reach envelope, turning circle. */
  aids: true,
};

/** Long enough for the slowest damped channel (λ = 3 / s) to settle below 0.1 %. */
const SETTLE_MS = 2600;

export function wake(): void {
  stage.awakeUntil = performance.now() + SETTLE_MS;
  // Behind a covering page it still draws until the machine has its paint.
  if (!stage.covered || !stage.painted) stage.invalidate?.();
}

export function setStageCovered(covered: boolean): void {
  if (covered === stage.covered) return;
  stage.covered = covered;
  if (!covered) wake();
}

/** Keep the stage drawing until the returned release function is called. */
export function holdAwake(): () => void {
  stage.ambient++;
  wake();
  return () => {
    stage.ambient--;
  };
}

/**
 * Frame delta for damping: clamps hitches and ignores the gap after a sleep. A step that is
 * no number or runs backwards (the clock was restarted) counts as one ordinary frame: a
 * single bad value would otherwise stay in every damped position for good.
 */
export const frameDelta = (dt: number): number => (dt >= 0 && dt <= 0.25 ? Math.min(dt, 0.1) : 1 / 60);

// ─────────────────────────────────────────────────────────────────────────────
// Movement outside the chapters
// ─────────────────────────────────────────────────────────────────────────────

/** Tracks by joint name: the keys of the machine's own *_TRACKS, or the extra ones below. */
export type Joints = Readonly<Record<string, ScalarTrack>>;

/**
 * The front page uses the same rigs as the machine pages, but tells another story with them:
 * its scenes and its recorded loops can lead single joints on tracks of their own. Two more
 * tracks work on every machine that has the part:
 *   speed   m/s driven on the spot: the wheels roll and the floor slides past
 *   sway    swing of the crane's hook, degrees to each side
 * On the machine pages `joints` is null and nothing of this happens.
 */
export const play = {
  joints: null as Joints | null,
  /** Position on those tracks: 0 … 1 through the scene, or through the loop. */
  at: 0,
  /** Seconds and metres since the machine was set up. */
  time: 0,
  metres: 0,
  /** Recorder only: metres driven in one loop. */
  loop: 0,
};

const NONE: ScalarTrack = [[0, 0]];

/** Where a joint should be now: on its chapter track, unless the front page leads it. */
export function joint(name: string, track: ScalarTrack, cf: number): number {
  const own = play.joints?.[name];
  return own ? sampleScalar(own, play.at) : sampleScalar(track, cf);
}

/** A movement that only the front page knows: zero everywhere else. */
export const extra = (name: 'speed' | 'sway' | 'yaw'): number => joint(name, NONE, 0);

/**
 * Angle that a wheel of this radius has turned by driving on the spot. In a recorded loop it
 * makes whole half turns, after which every wheel looks the same again, so the end of the
 * loop meets its start.
 */
export function driven(radius: number): number {
  if (!play.loop) return play.metres / radius;
  const halves = Math.max(1, Math.round(play.loop / (Math.PI * radius)));
  return (play.metres / play.loop) * halves * Math.PI;
}
