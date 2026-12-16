import { circleJoint, distance, LOADER_LINKS, rotate, type Point } from '../../../../lib/kinematics';
import { DEG } from '../../../../lib/tracks';

/**
 * The two linkages that make the machine recognisable, as planar mechanisms.
 *
 * LOADER (arm space: origin at the arm's rear pin, x towards the bucket pin). A rod from
 * the tower holds the lower end of a black lever that pivots on the arm; the tilt cylinder
 * runs from the lever's upper end to a link on the bucket. As the arm rises the rod turns
 * the lever, which keeps the bucket level.
 *
 * BUCKET (dipper space: origin at the boom nose, x towards the bucket pin). The cylinder
 * pushes a tipping lever on the dipper, and a link passes the push on to the bucket.
 */

const A = LOADER_LINKS.armLength;
export const TOWER = {
  /** Rear ends of the rod and of the lift cylinder, from the arm's rear pin, machine axes. */
  rod: [0.114, -0.23] as Point,
  lift: [0.03, -0.654] as Point,
};
export const LOADER_ARM = {
  lever: [1.054, 0.391] as Point,
  leverTop: 0.363,
  leverBottom: 0.358,
  rodLength: 1.041,
  liftRod: [1.522, 0.055] as Point,
  link: [1.98, 0.16] as Point,
  linkLength: 0.5,
  bucketLink: 0.56,
};
/** Link pin on the back of the loader bucket, in bucket space. */
export const LOADER_LUG: Point = [0.025, 0.42];

export interface LoaderPose {
  /** Rotation of the lever on the arm; 0 points its upper half along +y. */
  leverAngle: number;
  leverBottom: Point;
  leverTop: Point;
  /** Where the tilt cylinder meets the two links. */
  knee: Point;
  lug: Point;
}

/** All joints in arm space, for an arm raised by `arm` and a bucket at world angle `bucket`. */
export function loaderPose(arm: number, bucket: number): LoaderPose {
  const tower = rotate(TOWER.rod, -arm);
  const leverBottom = circleJoint(LOADER_ARM.lever, LOADER_ARM.leverBottom, tower, LOADER_ARM.rodLength, 1);
  const dx = LOADER_ARM.lever[0] - leverBottom[0];
  const dy = LOADER_ARM.lever[1] - leverBottom[1];
  const k = LOADER_ARM.leverTop / LOADER_ARM.leverBottom;
  const [lx, ly] = rotate(LOADER_LUG, bucket - arm);
  const lug: Point = [A + lx, ly];
  return {
    leverAngle: Math.atan2(dy, dx) - Math.PI / 2,
    leverBottom,
    leverTop: [LOADER_ARM.lever[0] + dx * k, LOADER_ARM.lever[1] + dy * k],
    knee: circleJoint(LOADER_ARM.link, LOADER_ARM.linkLength, lug, LOADER_ARM.bucketLink, 1),
    lug,
  };
}

/** Lift cylinder, base and rod end in machine axes relative to the arm's rear pin. */
export const liftCylinder = (arm: number): [Point, Point] => [TOWER.lift, rotate(LOADER_ARM.liftRod, arm)];

export const TIPPING = {
  /** Lever pivot, measured back from the bucket pin. */
  pivotBack: 0.275,
  pivotY: 0.058,
  lever: 0.425,
  link: 0.427,
};
/** Link pin on the excavator bucket, in bucket space. */
export const BUCKET_LUG: Point = [0.014, 0.376];

export interface TippingPose {
  knee: Point;
  lug: Point;
  pivot: Point;
}

/** Tipping lever and link for a bucket at `rel` to the dipper, whose bucket pin is at x = `pin`. */
export function tippingPose(pin: number, rel: number): TippingPose {
  const [lx, ly] = rotate(BUCKET_LUG, rel);
  const pivot: Point = [pin - TIPPING.pivotBack, TIPPING.pivotY];
  const lug: Point = [pin + lx, ly];
  return { knee: circleJoint(pivot, TIPPING.lever, lug, TIPPING.link, 1), lug, pivot };
}

/** Shortest and longest distance between two joints while `pose` runs through its range. */
export function stroke(samples: readonly [Point, Point][]): { min: number; max: number } {
  const all = samples.map(([a, b]) => distance(a, b));
  return { min: Math.min(...all), max: Math.max(...all) };
}

export const range = (from: number, to: number, n = 24) => Array.from({ length: n + 1 }, (_, i) => (from + ((to - from) * i) / n) * DEG);
