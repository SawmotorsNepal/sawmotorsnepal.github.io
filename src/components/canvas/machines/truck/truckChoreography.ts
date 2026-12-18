import type { ScalarTrack } from '../../../../lib/tracks';

/**
 * Truck crane choreography over the chapter coordinate (see craneChoreography.ts for the
 * rules: cf = 0 is the pose every product click returns to).
 *
 * Chapter 3: beams out, jacks down, boom up and round to the rear, out to 44 m at 80°, then
 * down along the load table. Chapter 4: both front axles steer, then all five jacks go down and
 * the upper part turns once around.
 */
export const TRUCK_TRACKS = {
  /** Derrick angle in degrees: −2° … +80°. */
  luff: [
    [-1, 0],
    [1.026, 0],
    [1.09, 24], // Ch2: derricking cylinder
    [1.14, 24],
    [1.21, 0],
    [2.13, 0],
    [2.24, 58],
    [2.36, 80], // Ch3: the end of the range
    [2.58, 80],
    [2.86, 42], // out along the load table
    [2.92, 42],
    [3.08, 0],
    [3.56, 0],
    [3.64, 26], // Ch4: clear of the cab, then once around
    [3.92, 26],
    [4.06, 0],
    [4.14, 0],
    [4.32, 34], // Ch5: room for the jib
    [5.05, 34],
    [5.25, 44],
  ],
  /** Telescoping 0 … 1 (11.6 … 44 m). */
  ext: [
    [-1, 0],
    [1.09, 0],
    [1.13, 0.05],
    [1.16, 0.05],
    [1.2, 0],
    [2.3, 0],
    [2.56, 1],
    [2.92, 1],
    [3.07, 0],
  ],
  /** Turn of the upper part in degrees. It works over the rear in Chapter 3. */
  slew: [
    [-1, 0],
    [1.2, 0],
    [1.235, 12],
    [1.262, -8],
    [1.29, 0],
    [2.14, 0],
    [2.33, 180],
    [2.95, 180],
    [3.07, 360],
    [3.64, 360],
    [3.92, 720],
  ],
  /** Outrigger beams 0 … 1, then the jacks. */
  beams: [
    [-1, 0],
    [2.0, 0],
    [2.09, 1],
    [2.97, 1],
    [3.07, 0],
    [3.42, 0],
    [3.52, 1],
    [3.95, 1],
    [4.06, 0],
  ],
  jacks: [
    [-1, 0],
    [2.08, 0],
    [2.14, 1],
    [2.92, 1],
    [2.98, 0],
    [3.5, 0],
    [3.57, 1],
    [3.91, 1],
    [3.97, 0],
  ],
  /** Steering of the first axle in degrees; the second one follows with less. */
  steer: [
    [-1, 0],
    [3.06, 0],
    [3.14, 32],
    [3.2, 32],
    [3.31, -32],
    [3.36, -32],
    [3.42, 0],
  ],
  roll: [
    [-1, 0],
    [3.04, 0],
    [3.42, 7],
  ],
  /** Hoist rope below the boom head (m). */
  rope: [
    [-1, 0.75],
    [1.036, 0.75],
    [1.09, 1.9],
    [1.15, 1.9],
    [1.2, 0.75],
    [2.14, 0.75],
    [2.4, 3.2],
    [2.56, 4.5],
    [2.9, 6],
    [3.06, 0.75],
    [3.6, 0.75],
    [3.7, 2.4],
    [3.9, 2.4],
    [4.05, 0.75],
    [4.14, 0.75],
    [4.32, 3],
  ],
  envelope: [
    [-1, 0],
    [2.34, 0],
    [2.44, 1],
    [2.88, 1],
    [2.96, 0],
  ],
  envelopeReveal: [
    [-1, 0],
    [2.36, 0],
    [2.54, 1],
  ],
  /** Rings on the ground while the upper part turns. */
  rings: [
    [-1, 0],
    [3.6, 0],
    [3.68, 1],
    [3.92, 1],
    [3.99, 0],
  ],
} satisfies Record<string, ScalarTrack>;
