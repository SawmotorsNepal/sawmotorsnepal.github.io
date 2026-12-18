import type { BoomVariant, CraneSpec } from '../../../../data/machines';
import { DEG, type ScalarTrack } from '../../../../lib/tracks';
import { calibrateBoom } from '../../../../lib/kinematics';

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
export interface CraneTracks {
  /** Boom luffing angle in degrees. */
  luff: ScalarTrack;
  /** Normalised telescopic extension 0 … 1. */
  ext: ScalarTrack;
  /** Articulated steering in degrees (spec: 40° either side). */
  steer: ScalarTrack;
  /** Outrigger deployment 0 … 1. */
  outrigger: ScalarTrack;
  /** Turn of the upper part in degrees, counted on through whole circles (FEX 360). */
  slew: ScalarTrack;
  /** Hoist rope pay-out below the boom head (m). */
  rope: ScalarTrack;
  /** Rolling distance (m) — wheels spin while articulating in Chapter 4. */
  roll: ScalarTrack;
  /** Working-envelope projection opacity and angular sweep. */
  envelope: ScalarTrack;
  envelopeReveal: ScalarTrack;
  /** Rings on the ground while the upper part turns. */
  rings: ScalarTrack;
}

/**
 * `rest` is the lowered boom, `top` the end of the luffing range and `chart` the angle at which
 * the leaflet draws the extended boom (the same on most cranes).
 */
const carry = (rest: number, top: number, chart: number): CraneTracks => ({
  luff: [
    [-1, rest],
    [1.026, rest],
    [1.088, 28], // Ch2: lift cylinders actuate
    [1.14, 28],
    [1.187, 8],
    [1.239, 8],
    [1.291, rest],
    [2.07, rest],
    [2.33, top], // Ch3: luff all the way up, fully retracted → minimum radius, max SWL
    [2.36, top],
    [2.53, chart],
    [2.56, chart],
    [2.84, 0], // lower to 0° fully extended → maximum radius
    [2.92, 0],
    [3.06, rest],
    [4.1, rest],
    [4.28, 30], // Ch5: raise to present attachments
    [5.05, 30],
    [5.25, 38],
  ],
  ext: [
    [-1, 0],
    [1.088, 0],
    [1.125, 0.35], // Ch2: extension cylinder
    [1.166, 0.35],
    [1.208, 0],
    [2.36, 0],
    [2.53, 1], // Ch3: extend with the boom up → maximum tip height
    [2.92, 1],
    [3.06, 0],
    [4.1, 0],
    [4.28, 0.3],
    [5.05, 0.3],
    [5.25, 0.5],
  ],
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
  outrigger: [
    [-1, 0],
    [3.6, 0],
    [3.76, 1],
    [3.92, 1],
    [4.04, 0],
  ],
  slew: [[-1, 0]],
  rings: [[-1, 0]],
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
  roll: [
    [-1, 0],
    [3.04, 0],
    [3.58, 7.5],
  ],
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
});

/** Part of a track from one chapter coordinate on, put behind the beginning of another. */
const splice = (head: ScalarTrack, at: number, tail: ScalarTrack): ScalarTrack => [...head.filter(([x]) => x < at), ...tail];

/**
 * A crane whose upper part turns (FEX 360). Chapter 2 also shows the slewing motor. In Chapter 4
 * the steering is quicker, then the four outriggers go out and the boom turns once around.
 */
function slewing(base: CraneTracks): CraneTracks {
  return {
    ...base,
    luff: [...splice(base.luff, 3.06, [[3.06, 0], [3.46, 0], [3.6, 24], [3.9, 24], [4.04, 0]]), ...base.luff.filter(([x]) => x >= 4.1)],
    steer: splice(base.steer, 3.06, [[3.06, 0], [3.15, 40], [3.21, 40], [3.32, -40], [3.38, -40], [3.46, 0]]),
    roll: [[-1, 0], [3.04, 0], [3.46, 6]],
    outrigger: [[-1, 0], [3.46, 0], [3.6, 1], [3.93, 1], [4.05, 0]],
    slew: [[-1, 0], [1.2, 0], [1.235, 14], [1.262, -10], [1.29, 0], [3.6, 0], [3.9, 360]],
    rings: [[-1, 0], [3.56, 0], [3.63, 1], [3.9, 1], [3.97, 0]],
  };
}

/**
 * Chapter 3 on outriggers: out and down, up with the boom, once around while it reaches further
 * out. Rings on the ground take the place of the upright reach projection.
 */
function onOutriggers(base: CraneTracks): CraneTracks {
  return {
    ...base,
    luff: [...splice(base.luff, 2.07, [[2.07, 0], [2.12, 0], [2.26, 58], [2.5, 58], [2.84, 32], [2.9, 32]]), ...base.luff.filter(([x]) => x >= 3.06)],
    ext: [...splice(base.ext, 2.2, [[2.2, 0], [2.34, 0.34], [2.5, 0.34], [2.8, 0.667], [2.9, 0.667]]), ...base.ext.filter(([x]) => x >= 3.06)],
    outrigger: [[-1, 0], [2.0, 0], [2.14, 1], [2.92, 1], [3.02, 0], ...base.outrigger.filter(([x]) => x >= 3.4)],
    envelope: [[-1, 0]],
    rings: [[-1, 0], [2.12, 0], [2.24, 1], [2.88, 1], [2.96, 0], ...base.rings.filter(([x]) => x >= 3.4)],
    slew: [...splice(base.slew, 2, [[2.24, 0], [2.88, 360]]), ...base.slew.filter(([x]) => x >= 3.4).map(([x, v]) => [x, v + 360] as const)],
  };
}

/** Tracks of one crane with the boom that is fitted. */
export function craneTracks(spec: CraneSpec, variant: BoomVariant): CraneTracks {
  const cal = calibrateBoom(spec, variant);
  const round = (rad: number) => Math.round(rad / DEG);
  // The FEX 360 carries its boom level, over the cab, and the FE 210 almost level, as on their
  // photos. The others hang it as low as they can.
  const rest = spec.slewing ? 0 : spec.id === 'fe210' ? -3 : Math.max(round(cal.luffMinRad), -7);
  const tracks = carry(rest, round(cal.luffMaxRad), round(cal.tipRad));
  if (!spec.slewing) return tracks;
  return variant.slews ? onOutriggers(slewing(tracks)) : slewing(tracks);
}
