import type { ScalarTrack } from '../../../../lib/tracks';

/**
 * Crane choreography — every kinematic channel as a keyframe track over the
 * continuous chapter coordinate `cf` (Chapter k spans [k-1, k)). The value at
 * cf = 0 is, by definition, Chapter 1's initial state; a product click forces
 * cf = 0 and snaps every channel to it.
 *
 * Chapter 2 is longer than the others: hydraulics up to 1.26, then three scenes in the
 * engine bay (boom stowed, chassis straight) up to 1.95. See data/engineScenes.ts.
 *
 * Chapter overlay text is visible for local t ≈ 0.06 … 0.84 of each chapter, so
 * the showcase motion happens inside that window and chapter-to-chapter "stow"
 * transitions happen in the hand-over between overlays.
 */
export const CRANE_TRACKS = {
  /** Boom luffing angle in degrees: spec range −7° … +70°. */
  luff: [
    [-1, -7],
    [1.026, -7],
    [1.088, 28], // Ch2: lift cylinders actuate
    [1.14, 28],
    [1.187, 8],
    [1.239, 8],
    [1.291, -7],
    [2.07, -7],
    [2.33, 70], // Ch3: luff to +70° fully retracted → minimum radius, max SWL
    [2.56, 70],
    [2.84, 0], // lower to 0° fully extended → maximum radius
    [2.92, 0],
    [3.06, -7],
    [4.1, -7],
    [4.28, 30], // Ch5: raise to present attachments
    [5.05, 30],
    [5.25, 38],
  ],
  /** Normalised telescopic extension 0 … 1. */
  ext: [
    [-1, 0],
    [1.088, 0],
    [1.125, 0.35], // Ch2: extension cylinder
    [1.166, 0.35],
    [1.208, 0],
    [2.36, 0],
    [2.53, 1], // Ch3: extend at +70° → maximum tip height
    [2.92, 1],
    [3.06, 0],
    [4.1, 0],
    [4.28, 0.3],
    [5.05, 0.3],
    [5.25, 0.5],
  ],
  /** Articulated steering in degrees (spec: 40° either side). */
  steer: [
    [-1, 0],
    [1.177, 0],
    [1.198, 12], // Ch2: steering cylinders
    [1.224, -12],
    [1.25, 0],
    [3.06, 0],
    [3.18, 40], // Ch4: full articulation both ways
    [3.28, 40],
    [3.42, -40],
    [3.5, -40],
    [3.58, 0],
  ],
  /** Front outrigger deployment 0 … 1. */
  outrigger: [
    [-1, 0],
    [3.6, 0],
    [3.76, 1],
    [3.92, 1],
    [4.04, 0],
  ],
  /** Hoist rope pay-out below the boom head (m). */
  rope: [
    [-1, 0.9],
    [1.036, 0.9],
    [1.088, 1.9], // Ch2: hoist pays out …
    [1.146, 1.9],
    [1.192, 0.9], // … and winds in
    [2.06, 0.9],
    [2.3, 2.2],
    [2.9, 2.2],
    [3.06, 0.9],
    [4.1, 0.9],
    [4.3, 2.6],
    [5.05, 2.6],
    [5.25, 2.2],
  ],
  /** Rolling distance (m) — wheels spin while articulating in Chapter 4. */
  roll: [
    [-1, 0],
    [3.04, 0],
    [3.58, 7.5],
  ],
  /** Working-envelope projection opacity and angular sweep. */
  envelope: [
    [-1, 0],
    [2.0, 0],
    [2.08, 1],
    [2.9, 1],
    [3.0, 0],
  ],
  envelopeReveal: [
    [-1, 0],
    [2.02, 0],
    [2.22, 1],
  ],
} satisfies Record<string, ScalarTrack>;
