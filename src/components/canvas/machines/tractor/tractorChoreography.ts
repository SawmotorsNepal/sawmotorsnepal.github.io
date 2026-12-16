import type { ScalarTrack } from '../../../../lib/tracks';

/**
 * Tractor choreography over the chapter coordinate (Chapter k spans [k−1, k)). Chapter 2
 * lifts and steers, Chapter 3 raises an implement, lowers it and drives it from the PTO,
 * Chapter 4 drives once around the published turning circle.
 */
export const TRACTOR_TRACKS = {
  /** Distance driven straight ahead (m). The floor slides past by the same amount. */
  roll: [
    [-1, 0],
    [2.62, 0],
    [2.92, 1.6], // Ch3: pulls the working implement
  ],
  /**
   * Steering as a share of the full lock: +1 = fully left, −1 = fully right. The angle itself
   * follows from the published turning circle (see turning.ts).
   */
  steer: [
    [-1, 0],
    [1.16, 0],
    [1.185, 0.6], // Ch2: steering circuit
    [1.215, -0.6],
    [1.25, 0],
    [3.03, 0],
    [3.1, 1], // Ch4: full lock to the left
    [3.9, 1],
    [3.97, 0],
  ],
  /** The same for models without a published circle: from lock to lock, standing still. */
  steerOnSpot: [
    [-1, 0],
    [1.16, 0],
    [1.185, 0.6],
    [1.215, -0.6],
    [1.25, 0],
    [3.05, 0],
    [3.2, 1],
    [3.42, 1],
    [3.62, -1],
    [3.84, -1],
    [3.97, 0],
  ],
  /** Rounds driven on the turning circle. A full round ends exactly where it began. */
  round: [
    [-1, 0],
    [3.09, 0],
    [3.91, 1],
  ],
  /** Rear linkage: 0 = implement on the ground, 1 = fully raised. */
  hitch: [
    [-1, 0.55],
    [0.98, 0.55],
    [1.03, 0.04], // Ch2: lift circuit
    [1.11, 1],
    [1.16, 0.55],
    [1.99, 0.55],
    [2.06, 0],
    [2.14, 0],
    [2.34, 1],
    [2.46, 1],
    [2.6, 0],
    // Draft control: small corrections while the implement works
    [2.7, 0],
    [2.75, 0.09],
    [2.8, 0.01],
    [2.85, 0.07],
    [2.9, 0],
    [2.96, 0.55],
  ],
  /** Speed of the PTO shaft as a share of its rated speed. */
  pto: [
    [-1, 0],
    [2.6, 0],
    [2.67, 1],
    [2.92, 1],
    [2.97, 0],
  ],
  /** The implement backs up to the linkage: 0 = away, 1 = coupled. */
  implement: [
    [-1, 0],
    [1.96, 0],
    [2.06, 1],
    [2.95, 1],
    [3.02, 0],
  ],
  /** Turning circle drawn on the ground. */
  circle: [
    [-1, 0],
    [3.05, 0],
    [3.12, 1],
    [3.9, 1],
    [3.97, 0],
  ],
} satisfies Record<string, ScalarTrack>;

/** Phase labels shown live in the HUD during Chapter 3. */
export const HITCH_PHASES: readonly { at: number; label: string }[] = [
  { at: 2.0, label: 'Coupled' },
  { at: 2.14, label: 'Raising' },
  { at: 2.34, label: 'Raised' },
  { at: 2.46, label: 'Lowering' },
  { at: 2.6, label: 'PTO work' },
  { at: 2.92, label: 'Raising' },
];

export function hitchPhaseIndex(cf: number): number {
  if (cf < 2 || cf >= 3) return -1;
  let index = 0;
  HITCH_PHASES.forEach((p, i) => cf >= p.at && (index = i));
  return index;
}

/** Angle of the lower links, degrees from horizontal, positive upwards. */
export const LINK_ANGLE = { down: -19, up: 25 } as const;
