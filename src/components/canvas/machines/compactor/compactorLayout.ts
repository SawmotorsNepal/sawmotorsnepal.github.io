import type { CompactorModel, CompactorSpec, DrumType } from '../../../../data/machines';
import type { V3 } from '../../parts/geometry';

/**
 * Proportions of the soil compactor, measured on the side photo and the dimension drawing
 * of the leaflet. Origin: the articulation joint, halfway between drum and rear axle;
 * x forward, y up, z to the left, metres.
 */
export function compactorLayout(spec: CompactorSpec, model: CompactorModel, drum: DrumType) {
  const D = spec.dimensions;
  const half = D.wheelbaseMm / 2000;
  const version = spec.models[model];
  const long = model === 'fsd124';
  const overhang = version.lengthMm / 1000 - 2 * half;
  // The longer model grows mostly at the tail; both ends together give the published length.
  const ahead = long ? 1.16 : 1.06;
  const tyre = spec.tyres[0].rig;
  return {
    drumX: half,
    rearX: -half,
    drumR: D.drumDiameterMm / 2000,
    drumHalf: D.drumWidthMm / 2000,
    sideHalf: D.overallWidthMm / 2000,
    front: half + ahead,
    rear: -(half + overhang - ahead),
    canopyY: D.heightOverCanopyMm / 1000,
    consoleY: D.heightMm / 1000,
    clearance: D.groundClearanceMm / 1000,
    tyre,
    tyreR: tyre.diameterM / 2,
    tyreZ: D.overallWidthMm / 2000 - tyre.widthM / 2 - 0.02,
    /** Height of the pads, which lift the drum off hard ground. */
    pad: drum === 'pd' ? spec.pads.heightMm / 1000 : 0,
    driven: drum !== 'std',
    name: version.name,
  };
}

export type Layout = ReturnType<typeof compactorLayout>;

/** Engine under the rear hood, radiator at the tail. */
export const ENGINE = { position: [-1.97, 1.12, 0] as V3, scale: 0.72 };
export const STACK: V3 = [-1.5, 2.12, -0.2];
export const STACK_HEIGHT = 0.3;
export const AIR_CLEANER: V3 = [-1.07, 2.22, 0.2];
