import type { CraneSpec } from '../../../../data/machines';
import { boomTip, distance, type BoomCalibration } from '../../../../lib/kinematics';
import { DEG } from '../../../../lib/tracks';
import type { Corner, V3 } from '../../parts/geometry';
import { cylinderLengths } from '../../parts/HydraulicCylinder';
import type { WheelDef } from '../../parts/WheelSet';

/**
 * Crane proportions, measured on the side view of the FC-21 leaflet (wheelbase 4.3 m).
 * Outlines are written in "leaflet metres": x forward from the rear axle, y above ground.
 * `X` and `Y` turn them into rig space, whose origin is the articulation joint, and fit the
 * FC-15: shorter by its wheelbase, lower by its smaller tyres, narrower by its width.
 */
export function craneLayout(spec: CraneSpec, cal: BoomCalibration) {
  const wb = spec.dimensions.wheelbaseMm / 1000;
  const tyre = spec.tyres[0].rig;
  const R = tyre.diameterM / 2;
  const kx = wb / 4.3;
  const ky = (2 * R + 0.2) / 1.32;
  const kz = spec.dimensions.overallWidthM / 2.5;
  const rearAxle = -0.44 * wb;
  const frontAxle = 0.56 * wb;
  const X = (m: number) => rearAxle + m * kx;
  const Y = (m: number) => m * ky;
  /** Outline in leaflet metres → rig space. */
  const at = (points: readonly Corner[]): Corner[] => points.map(([x, y, r]): Corner => [X(x), Y(y), r]);

  const track = spec.dimensions.wheelTrackMm / 1000;
  const dual = tyre.widthM / 2 + 0.012;
  const halfW = spec.dimensions.overallWidthM / 2;
  const pivot = { x: X(2.267), y: cal.pivotHeightM, z: -0.36 * kz };
  const frameTop = Y(0.92);

  // Lift cylinders: tower foot → underside of the boom (boom space: origin at the pin).
  const liftBase = [pivot.x - 0.07 * kx, Y(0.9)] as const;
  const liftRod = [2.42 * kx, 0.11 * ky] as const;
  let minLen = Infinity;
  let maxLen = 0;
  for (let a = cal.luffMinRad; a <= cal.luffMaxRad + 1e-6; a += DEG) {
    const end = [pivot.x + liftRod[0] * Math.cos(a) - liftRod[1] * Math.sin(a), pivot.y + liftRod[0] * Math.sin(a) + liftRod[1] * Math.cos(a)] as const;
    const len = distance(liftBase, end);
    minLen = Math.min(minLen, len);
    maxLen = Math.max(maxLen, len);
  }

  const duals = (x: number): WheelDef[] =>
    [-1, 1].flatMap((side) => [-1, 1].map((d) => ({ x, y: R, z: side * (track / 2 + d * dual), mirror: side < 0 })));

  const engineScale = 0.9 * Math.min(kx, ky);
  return {
    wb,
    kx,
    ky,
    kz,
    X,
    Y,
    at,
    track,
    tyre,
    R,
    halfW,
    rearAxle,
    frontAxle,
    pivot,
    frameTop,
    /** Inner radius of the wheel arches. */
    arch: R + 0.1,
    /** Width of one pair of dual wheels. */
    dualW: tyre.widthM * 2 + 0.05,
    innerW: 2 * (track / 2 - dual - tyre.widthM / 2 - 0.04),
    engine: { x: X(-1.24) + 0.92 * engineScale, y: frameTop + 0.02, scale: engineScale },
    stack: { base: [X(-0.6), Y(1.8), 0.42 * kz] as V3, height: 0.36 * ky },
    airCleaner: [X(-0.07), Y(1.86), 0.18 * kz] as V3,
    bumper: { x0: X(4.93), x1: X(5.2), y0: Y(0.36), y1: Y(0.93) },
    cabZ: 0.72 * kz,
    cabHalfW: 0.48 * kz,
    boomH: 0.487 * ky,
    boomW: 0.46 * kz,
    /** Winch centre relative to the boom axis. */
    winch: { x: -0.94 * kx, y: 0.28 * ky },
    liftBase,
    liftRod,
    liftZ: 0.29 * kz,
    lift: cylinderLengths(minLen, maxLen),
    steer: cylinderLengths(0.62 * kx, 1.05 * kx),
    frontWheels: duals(frontAxle),
    rearWheels: duals(rearAxle),
    falls: Math.max(2, parseInt(spec.hoist.ropeFalls, 10) || 4),
    hookScale: spec.capacityT >= 20 ? 1.18 : 1,
    /** Front of the machine at rest, for the blueprint scan. */
    nose: pivot.x + boomTip(cal, cal.luffMinRad, cal.retractedLengthM)[0],
  };
}

export type Layout = ReturnType<typeof craneLayout>;
