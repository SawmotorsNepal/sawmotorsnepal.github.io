import type { BackhoeSpec } from '../../../../data/machines';
import {
  loaderMaxLiftRad,
  loaderMinLiftRad,
  maxDepthU,
  BACKHOE_LINKS,
  solveArm,
  solveArmAbs,
  solveTwoLink,
  type ArmAngles,
  type DipperState,
} from '../../../../lib/kinematics';
import { clamp, DEG, lerp, segment, type ScalarTrack } from '../../../../lib/tracks';

/** Arm pose in joint space: absolute boom & dipper angles + bucket RELATIVE to dipper. */
export interface ArmPose {
  boom: number;
  dipper: number;
  rel: number;
}

type PoseFn = (d: DipperState) => ArmPose;

const tmp: ArmAngles = { boom: 0, dipper: 0, bucket: 0 };
const fromAngles = (a: ArmAngles, d: DipperState): ArmPose => ({
  boom: a.boom,
  dipper: a.dipper,
  rel: clamp(a.bucket - a.dipper, d.relMin, d.relMax),
});
const deg = (boom: number, dipper: number, rel: number): ArmPose => ({ boom: boom * DEG, dipper: dipper * DEG, rel: rel * DEG });

const atDepth = (d: DipperState) => solveArmAbs(maxDepthU(d), -d.digDepth, -90 * DEG, d, tmp);
/** Full height with the teeth pointing in direction `bucketDeg`. */
const atHeight = (d: DipperState, bucketDeg: number): ArmPose => {
  solveTwoLink(d.pinU, d.pinV, BACKHOE_LINKS.boom, d.lengthM, tmp);
  tmp.bucket = bucketDeg * DEG;
  return fromAngles(tmp, d);
};

/**
 * Named arm poses. Showcase poses are SOLVED with IK so the bucket teeth land on
 * the published figures of the fitted dipper — at those keyframes the HUD reads the
 * brochure numbers exactly. At full height one pose gives three of them: teeth down is the
 * load-over height, teeth out the reach at full height, teeth up the working height.
 */
export const ARM_POSES: Readonly<Record<string, PoseFn>> = {
  // Stowed across the rear frame, 3.6 m high.
  transport: () => deg(80, -80, -60),
  demoA: () => deg(60, -50, -30),
  demoB: () => deg(52, -88, -110),
  reach: (d) => fromAngles(solveArm(d.reachGround, 0, 0, d, tmp), d),
  depth: (d) => fromAngles(atDepth(d), d),
  curl: (d) => ({ ...fromAngles(atDepth(d), d), rel: -105 * DEG }),
  carry: (d) => atHeight(d, -90),
  out: (d) => atHeight(d, 0),
  up: (d) => atHeight(d, 90),
  display: () => deg(55, -60, -35),
};

/** Arm keyframes over the chapter coordinate. */
export const ARM_KEYS: readonly { at: number; pose: string }[] = [
  { at: -1, pose: 'transport' },
  { at: 1.05, pose: 'transport' },
  { at: 1.1, pose: 'demoA' }, // Ch2: boom / dipper / bucket circuits actuate
  { at: 1.15, pose: 'demoB' },
  { at: 1.2, pose: 'transport' },
  { at: 2.29, pose: 'transport' },
  // Ch3: dig cycle on published figures — each spec pose is HELD briefly so the
  // HUD settles on the brochure number when the reader pauses.
  { at: 2.37, pose: 'reach' },
  { at: 2.4, pose: 'reach' },
  { at: 2.47, pose: 'depth' },
  { at: 2.5, pose: 'depth' },
  { at: 2.55, pose: 'curl' },
  { at: 2.62, pose: 'carry' },
  { at: 2.72, pose: 'carry' },
  { at: 2.75, pose: 'out' },
  { at: 2.775, pose: 'out' },
  { at: 2.8, pose: 'up' },
  { at: 2.825, pose: 'up' },
  { at: 2.91, pose: 'transport' },
  { at: 4.08, pose: 'transport' },
  { at: 4.28, pose: 'display' }, // Ch5: present the rear tool
  { at: 6, pose: 'display' },
];

export function sampleArm(cf: number, d: DipperState, out: ArmPose): ArmPose {
  const { a, b, t } = segment(ARM_KEYS, cf);
  const pa = ARM_POSES[a.pose](d);
  const pb = a === b ? pa : ARM_POSES[b.pose](d);
  out.boom = lerp(pa.boom, pb.boom, t);
  out.dipper = lerp(pa.dipper, pb.dipper, t);
  out.rel = lerp(pa.rel, pb.rel, t);
  return out;
}

export function backhoeTracks(spec: BackhoeSpec) {
  const maxLift = loaderMaxLiftRad(spec) / DEG;
  const minLift = loaderMinLiftRad() / DEG;
  const carry = minLift + 6;
  const rollback = spec.loader.rollbackAtGroundDeg;
  const dump = -spec.loader.dumpAngleDeg;
  const side = spec.excavator.kingPostTravelM / 2;
  return {
    /** Slew (swing) in degrees. 90 = stowed across the machine, 0 = straight back. */
    slew: [
      [-1, 90],
      [1.02, 90],
      [1.065, 0],
      [1.19, 0],
      [1.235, 90],
      [2.23, 90],
      [2.3, 0],
      [2.64, 0],
      [2.7, 75],
      [2.83, 75],
      [2.92, 90],
      [3.66, 90],
      [3.71, 0],
      [3.9, 0],
      [3.97, 90],
      [4.1, 90],
      [4.24, 0],
    ],
    /** King post position on its rails (m). Stowed on the right, so the folded arm is centred. */
    kingPost: [
      [-1, -side],
      [1.02, -side],
      [1.065, 0],
      [1.19, 0],
      [1.235, -side],
      [2.23, -side],
      [2.3, 0],
      [2.84, 0],
      [2.92, -side],
      [3.72, -side],
      [3.81, side], // Ch4: the whole travel, from one end to the other
      [3.83, side],
      [3.91, -side],
      [4.1, -side],
      [4.24, 0],
    ],
    /** Loader arm lift angle (deg). Max lift reproduces the 3.63 m bucket pin height. */
    loaderLift: [
      [-1, carry],
      [1.036, carry],
      [1.088, -2],
      [1.146, -2],
      [1.187, carry],
      [2.04, carry],
      [2.13, maxLift],
      [2.19, maxLift],
      [2.26, minLift],
      [2.9, minLift],
      [3.04, carry],
      [4.08, carry],
      [4.28, -14],
      [6, -14],
    ],
    /** Loader bucket world angle (deg): +rollback, −dump (spec 44° / 45°). */
    loaderBucket: [
      [-1, rollback],
      [1.036, rollback],
      [1.088, 30],
      [1.146, 30],
      [1.187, rollback],
      [2.04, rollback],
      [2.13, 20],
      [2.17, dump],
      [2.21, dump],
      [2.26, 0],
      [2.9, 0],
      [3.04, rollback],
      [4.08, rollback],
      [4.28, 8],
      [6, 8],
    ],
    stabilizer: [
      [-1, 0],
      [2.2, 0],
      [2.26, 1],
      [2.88, 1],
      [2.98, 0],
      [3.56, 0],
      [3.66, 1],
      [3.95, 1],
      [4.05, 0],
    ],
    steer: [
      [-1, 0],
      [1.177, 0],
      [1.198, 10],
      [1.224, -10],
      [1.25, 0],
      [3.06, 0],
      [3.16, 30],
      [3.26, 30],
      [3.36, -30],
      [3.44, -30],
      [3.52, 0],
    ],
    /** Centrally pivoted front axle oscillation (deg). */
    axleRoll: [
      [-1, 0],
      [3.18, 0],
      [3.26, 7],
      [3.36, -7],
      [3.46, 0],
    ],
    roll: [
      [-1, 0],
      [3.04, 0],
      [3.54, 6],
    ],
    envelope: [
      [-1, 0],
      [2.29, 0],
      [2.35, 1],
      [2.86, 1],
      [2.94, 0],
    ],
    envelopeReveal: [
      [-1, 0],
      [2.29, 0],
      [2.42, 1],
    ],
    groundOpacity: [
      [-1, 1],
      [2.3, 1],
      [2.38, 0.3],
      [2.86, 0.3],
      [2.95, 1],
    ],
  } satisfies Record<string, ScalarTrack>;
}

/** Dig-cycle phase labels shown live in the HUD during Chapter 3. */
export const DIG_PHASES: readonly { at: number; label: string }[] = [
  { at: 2.0, label: 'Loader lift' },
  { at: 2.15, label: 'Loader dump' },
  { at: 2.2, label: 'Stabilizers down' },
  { at: 2.3, label: 'Reach out' },
  { at: 2.41, label: 'Penetrate to max depth' },
  { at: 2.51, label: 'Curl' },
  { at: 2.56, label: 'Lift to load-over' },
  { at: 2.64, label: 'Swing' },
  { at: 2.725, label: 'Dump at full height' },
  { at: 2.78, label: 'Max working height' },
  { at: 2.83, label: 'Return to travel' },
];

export function digPhaseIndex(cf: number): number {
  if (cf < 2 || cf >= 3) return -1;
  let idx = 0;
  for (let i = 0; i < DIG_PHASES.length; i++) if (cf >= DIG_PHASES[i].at) idx = i;
  return idx;
}
