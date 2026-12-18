import { FETC } from '../../../../data/machines';
import { clamp, DEG } from '../../../../lib/tracks';
import { cylinderLengths } from '../../parts/HydraulicCylinder';

/**
 * FETC 800, measured on the side and plan views of its leaflet. Lengths along the truck are
 * the printed ones; heights above the deck are read from the drawing.
 *
 * Truck space: x forward from the slewing centre, y up, z to the right. The truck stands the
 * other way round on stage (nose towards −x), because its crane cab is on the left side: that
 * side then faces the camera and the light, as on the photos. `stageX` converts.
 */
const D = FETC.dimensions;
const [overhang, a12, a23, a34, rearOverhang] = D.axlesMm.map((mm) => mm / 1000);

/** From the plan view: 8.52 m from the slewing centre to the cab front, 3.35 m to the rear edge. */
const FRONT = 8.54;
/** Distance behind the front of the truck → truck space. */
export const F = (behindFront: number) => FRONT - behindFront;

export const TRUCK = {
  front: FRONT,
  rear: F(overhang + a12 + a23 + a34 + rearOverhang),
  axles: [F(overhang), F(overhang + a12), F(overhang + a12 + a23), F(overhang + a12 + a23 + a34)] as const,
  halfW: D.widthMm / 2000,
  deck: D.deckHeightMm / 1000,
  trackFront: D.trackFrontMm / 1000,
  trackRear: D.trackRearMm / 1000,
  tyre: FETC.tyres[0].rig,
  tail: D.tailRadiusMm / 1000,
  /** Underside of the counterweight (printed beside the deck height on the side view). */
  tailUnderside: 2.4,
  tailHalfW: 2.585 / 2,
  /** Jacks, from the slewing centre: printed 2,950 and 3,150 mm. The beams of both sides pass each other. */
  jacks: { front: 2.95, rear: -3.15, stagger: 0.36 },
  spread: FETC.outriggers.baseM.width / 2,
  stowed: 1.3,
} as const;

/** World x of the slewing centre: the truck stands in the middle of the stage. */
const STAGE_X = 2.4;
export const stageX = (x: number) => STAGE_X - x;

const LENGTHS = FETC.boom.lengthsM;
export const BOOM = {
  /** Boom pin, behind the slewing centre. */
  pivot: [-1.6, 3.32] as const,
  retracted: LENGTHS[0],
  max: LENGTHS[LENGTHS.length - 1],
  /** Height and width of the five sections. */
  sections: [[0.82, 0.68], [0.735, 0.6], [0.655, 0.525], [0.58, 0.455], [0.505, 0.385]] as const,
  /** Pin of the derricking cylinder on the turntable, and its lug on the boom (boom space). */
  liftBase: [0.66, 2.3] as const,
  liftRod: [6.25, -0.52] as const,
} as const;

export const boomLengthAt = (ext: number) => BOOM.retracted + clamp(ext, 0, 1) * (BOOM.max - BOOM.retracted);

/**
 * The twin cylinders move the sections one after the other: the second section alone up to
 * 19.7 m, then the other three together in the three equal steps of the load table.
 */
export function sectionTravel(lengthM: number, out: number[]): number[] {
  const own = LENGTHS[2] - LENGTHS[0];
  const total = lengthM - BOOM.retracted;
  out[0] = Math.min(total, own);
  const rest = Math.max(0, total - own) / 3;
  out[1] = rest;
  out[2] = rest;
  out[3] = rest;
  return out;
}

/** Boom head in truck space, with the upper part pointing forwards. */
export const boomHead = (luffRad: number, lengthM: number): [x: number, y: number] => [BOOM.pivot[0] + lengthM * Math.cos(luffRad), BOOM.pivot[1] + lengthM * Math.sin(luffRad)];

export const liftRodAt = (luffRad: number): [x: number, y: number] => {
  const [x, y] = BOOM.liftRod;
  const c = Math.cos(luffRad);
  const s = Math.sin(luffRad);
  return [BOOM.pivot[0] + x * c - y * s, BOOM.pivot[1] + x * s + y * c];
};

const reach = (deg: number) => {
  const [x, y] = liftRodAt(deg * DEG);
  return Math.hypot(x - BOOM.liftBase[0], y - BOOM.liftBase[1]);
};
export const LIFT = cylinderLengths(reach(FETC.boom.luffing.minDeg), reach(FETC.boom.luffing.maxDeg));

/** Engine under the white cover behind the cab, in world space. Its radiator looks forwards. */
export const ENGINE = { scale: 1.02, position: [stageX(F(2.1)) + 0.95, 1.22, 0] as const };
/** Exhaust stack behind the cab on the camera's side, air cleaner on the other one (world space). */
export const STACK = { base: [stageX(F(2.26)), 2.3, 0.72] as const, height: 0.62 };
export const AIR = [stageX(F(2.28)), 2.6, -0.3] as const;

/** Jib geometry: 9.6 m of lattice, then a tube that makes it 16.1 m. */
export const JIB = { short: FETC.jib.lengthsM[0], long: FETC.jib.lengthsM[1] } as const;
