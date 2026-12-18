import type { CraneModelId, CraneSpec } from '../../../../data/machines';
import { boomTip, distance, type BoomCalibration } from '../../../../lib/kinematics';
import { DEG } from '../../../../lib/tracks';
import type { Corner, V3 } from '../../parts/geometry';
import { cylinderLengths } from '../../parts/HydraulicCylinder';
import type { WheelDef } from '../../parts/WheelSet';

/** Where a crane departs from the proportions of the FC-21, measured on the side view of its own leaflet. Metres. */
interface Own {
  /** Articulation joint, ahead of the rear axle. */
  joint?: number;
  /** Stretch of the outlines behind the rear axle and ahead of the front axle. */
  tail?: number;
  nose?: number;
  /** Stretch in height. */
  ky?: number;
  /** Wheel track where the leaflet gives none. Never shown as a figure. */
  track?: readonly [front: number, rear: number];
  /** Width of the rear half, where the front half is wider. */
  rearWidth?: number;
  /** Boom pin and slewing centre, ahead of the rear axle. */
  pivot?: number;
  slewCentre?: number;
}
const OWN: Partial<Record<CraneModelId, Own>> = {
  fe150: { joint: 2.1, tail: 0.95, ky: 1 },
  fe300: { joint: 2.5, tail: 0.96, nose: 1, ky: 1.03 },
  fex360: { joint: 1.9, tail: 0.93, nose: 0.96, ky: 1.04, track: [2.26, 1.84], rearWidth: 2.5, pivot: 1.94, slewCentre: 3.21 },
};

/** Lengthwise and height scale of a crane: outlines in leaflet metres → rig space. */
export function craneFrame(spec: CraneSpec) {
  const own = OWN[spec.id] ?? {};
  const wb = spec.dimensions.wheelbaseMm / 1000;
  const R = spec.tyres[0].rig.diameterM / 2;
  const kx = wb / 4.3;
  const ky = own.ky ?? (2 * R + 0.2) / 1.32;
  const joint = own.joint ?? 0.44 * wb;
  const rearAxle = -joint;
  const frontAxle = wb - joint;
  const { tail = kx, nose = kx } = own;
  const X = (m: number) => {
    if (m < 0) return rearAxle + m * tail;
    if (m > 4.3) return frontAxle + (m - 4.3) * nose;
    return m < 1.892 ? rearAxle + m * (joint / 1.892) : ((m - 1.892) * frontAxle) / 2.408;
  };
  const Y = (m: number) => m * ky;
  return { own, wb, kx, ky, tailK: tail, rearAxle, frontAxle, X, Y, pivotX: own.pivot === undefined ? X(2.267) : rearAxle + own.pivot, slewX: own.slewCentre === undefined ? null : rearAxle + own.slewCentre };
}

/**
 * Crane proportions, measured on the side view of the FC-21 leaflet (wheelbase 4.3 m).
 * Outlines are written in "leaflet metres": x forward from the rear axle, y above ground.
 * `X` and `Y` turn them into rig space, whose origin is the articulation joint, and fit the
 * other cranes: by their wheelbase, the size of their tyres and their width, and by what `OWN`
 * says about them.
 */
export function craneLayout(spec: CraneSpec, cal: BoomCalibration) {
  const { own, wb, kx, ky, tailK, rearAxle, frontAxle, X, Y, pivotX, slewX } = craneFrame(spec);
  /** Outline in leaflet metres → rig space. */
  const at = (points: readonly Corner[]): Corner[] => points.map(([x, y, r]): Corner => [X(x), Y(y), r]);

  const printed = spec.dimensions.wheelTrackMm;
  const tracks = own.track ?? (typeof printed === 'number' ? [printed / 1000, printed / 1000] : [printed![0] / 1000, printed![1] / 1000]);
  /** Everything that belongs to one half of the machine: its axle, its wheels and its width. */
  const half = (end: 0 | 1, axle: number) => {
    const tyre = (spec.tyres[end] ?? spec.tyres[0]).rig;
    const twin = (spec.tyres[end] ?? spec.tyres[0]).count !== 2;
    const R = tyre.diameterM / 2;
    const track = tracks[end];
    const width = end === 1 && own.rearWidth ? own.rearWidth : spec.dimensions.overallWidthM;
    const dual = tyre.widthM / 2 + 0.012;
    const wheels = [-1, 1].flatMap((side) => (twin ? [-1, 1] : [0]).map((d): WheelDef => ({ x: axle, y: R, z: side * (track / 2 + d * dual), mirror: side < 0 })));
    return {
      kz: width / 2.5,
      halfW: width / 2,
      track,
      tyre,
      R,
      /** Inner radius of the wheel arches. */
      arch: R + 0.1,
      /** Width of the wheels on one side. */
      dualW: twin ? tyre.widthM * 2 + 0.05 : tyre.widthM + 0.04,
      innerW: 2 * (track / 2 - (twin ? dual : 0) - tyre.widthM / 2 - 0.04),
      wheels,
    };
  };
  const front = half(0, frontAxle);
  const back = half(1, rearAxle);
  const { kz } = front;

  const pivot = { x: pivotX, y: cal.pivotHeightM, z: slewX === null ? -0.36 * kz : 0 };
  const frameTop = Y(0.92);

  // Lift cylinders: tower foot → underside of the boom (boom space: origin at the pin). On a
  // turning upper part they stand beside the boom, between its cheeks and the pin's level.
  const liftBase: readonly [number, number] = slewX === null ? [pivot.x - 0.07 * kx, Y(0.9)] : [slewX - 0.28, 2.25];
  const liftRod: readonly [number, number] = slewX === null ? [2.42 * kx, 0.11 * ky] : [2.55, 0];
  let minLen = Infinity;
  let maxLen = 0;
  for (let a = cal.luffMinRad; a <= cal.luffMaxRad + 1e-6; a += DEG) {
    const end = [pivot.x + liftRod[0] * Math.cos(a) - liftRod[1] * Math.sin(a), pivot.y + liftRod[0] * Math.sin(a) + liftRod[1] * Math.cos(a)] as const;
    const len = distance(liftBase, end);
    minLen = Math.min(minLen, len);
    maxLen = Math.max(maxLen, len);
  }

  const engineScale = 0.9 * Math.min(kx, ky);
  const base = {
    wb,
    kx,
    ky,
    /** Stretch of everything behind the rear axle. */
    tailK,
    X,
    Y,
    at,
    rearAxle,
    frontAxle,
    pivot,
    frameTop,
    engine: { x: X(-1.24) + 0.92 * engineScale, y: frameTop + 0.02, scale: engineScale },
    stack: { base: [X(-0.6), Y(1.8), 0.42 * back.kz] as V3, height: 0.36 * ky },
    airCleaner: [X(-0.07), Y(1.86), 0.18 * back.kz] as V3,
    bumper: { x0: X(4.93), x1: X(5.2), y0: Y(0.36), y1: Y(0.93) },
    cabZ: slewX === null ? 0.72 * kz : 1.0,
    cabHalfW: slewX === null ? 0.48 * kz : 0.46,
    boomH: slewX === null ? 0.487 * ky : 0.45,
    boomW: slewX === null ? 0.46 * kz : 0.42,
    /** Winch centre relative to the boom axis; on a turning upper part it stays behind the pin, above the counterweight. */
    winch: slewX === null ? { x: -0.94 * kx, y: 0.28 * ky } : { x: -0.82, y: 0.46 },
    liftBase,
    liftRod,
    liftZ: slewX === null ? 0.29 * kz : 0.385,
    lift: cylinderLengths(minLen, maxLen),
    steer: cylinderLengths(0.62 * kx, 1.05 * kx),
    falls: Math.max(2, parseInt(spec.hoist.ropeFalls, 10) || 4),
    hookScale: spec.capacityT >= 30 ? 1.34 : spec.capacityT >= 25 ? 1.26 : spec.capacityT >= 20 ? 1.18 : 1,
    /** Front of the machine at rest, for the blueprint scan. */
    nose: pivot.x + boomTip(cal, cal.luffMinRad, cal.retractedLengthM)[0],
    /** Centre of the slew ring (FEX 360), or null where the boom tower stands on the frame. */
    slew: slewX === null ? null : { x: slewX, ringY: Y(1.335), ringTop: 1.66 },
  };
  return {
    ...base,
    ...front,
    frontWheels: front.wheels,
    rearWheels: back.wheels,
    /** The same layout for the rear half: its own wheels and width. */
    back: { ...base, ...back, frontWheels: front.wheels, rearWheels: back.wheels },
  };
}

type Half = Omit<ReturnType<typeof craneLayout>, 'back'>;
export type Layout = Half;
export type FullLayout = ReturnType<typeof craneLayout>;
