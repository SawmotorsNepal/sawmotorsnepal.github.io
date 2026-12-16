import type { VibrationMode } from '../../../../data/machines';
import type { ScalarTrack } from '../../../../lib/tracks';

/**
 * Soil compactor choreography over the chapter coordinate (Chapter k spans [k−1, k)).
 * Chapter 2 runs the three circuits one after the other, Chapter 3 compacts a strip of
 * soil in three passes, Chapter 4 bends and tips the machine in the middle.
 */
export const COMPACTOR_TRACKS = {
  /** Distance rolled (m). The soil of Chapter 3 moves with it. */
  roll: [
    [-1, 0],
    [1.03, 0],
    [1.11, 1.8], // Ch2: travel circuit
    [1.2, 0],
    [2.04, 0],
    [2.9, 5.2],
    [3.04, 5.2],
    [3.58, 12.5],
  ],
  /** Articulation in degrees (spec: 37° either side). */
  steer: [
    [-1, 0],
    [1.19, 0],
    [1.21, 14], // Ch2: steering circuit
    [1.235, -14],
    [1.26, 0],
    [3.06, 0],
    [3.18, 37],
    [3.28, 37],
    [3.42, -37],
    [3.5, -37],
    [3.58, 0],
  ],
  /** Oscillation of the drum half in degrees (spec: 10° either side). */
  oscillation: [
    [-1, 0],
    [3.6, 0],
    [3.68, 10],
    [3.74, 10],
    [3.84, -10],
    [3.9, -10],
    [3.97, 0],
  ],
  /** Opens the near side of the drum to show the vibration shaft. */
  drumCut: [
    [-1, 0],
    [2.2, 0],
    [2.3, 1],
    [2.9, 1],
    [2.97, 0],
  ],
  soil: [
    [-1, 0],
    [1.99, 0],
    [2.06, 1],
    [2.94, 1],
    [3.0, 0],
  ],
  groundOpacity: [
    [-1, 1],
    [2.0, 1],
    [2.07, 0],
    [2.93, 0],
    [3.01, 1],
  ],
} satisfies Record<string, ScalarTrack>;

/** Vibration setting by chapter coordinate: a short demonstration, then the three passes. */
const VIBRATION: readonly { from: number; to: number; mode: VibrationMode }[] = [
  { from: 1.11, to: 1.15, mode: 'low' },
  { from: 1.15, to: 1.19, mode: 'high' },
  { from: 2.32, to: 2.6, mode: 'low' },
  { from: 2.6, to: 2.9, mode: 'high' },
];

export const vibrationAt = (cf: number): VibrationMode | 'off' => VIBRATION.find((v) => cf >= v.from && cf < v.to)?.mode ?? 'off';

/** Phase labels shown live in the HUD during Chapter 3. */
export const COMPACT_PHASES: readonly { at: number; label: string }[] = [
  { at: 2.0, label: 'Static pass' },
  { at: 2.32, label: 'Low amplitude' },
  { at: 2.6, label: 'High amplitude' },
  { at: 2.9, label: 'Compacted' },
];

export function compactPhaseIndex(cf: number): number {
  if (cf < 2 || cf >= 3) return -1;
  let index = 0;
  COMPACT_PHASES.forEach((p, i) => cf >= p.at && (index = i));
  return index;
}
