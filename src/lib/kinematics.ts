import { FBL, type BackhoeSpec, type BoomVariant, type CraneModelId, type CraneSpec, type DipperMode, type LoadChart, type LoadTable } from '../data/machines';
import { DEG, clamp, lerp } from './tracks';

// ─────────────────────────────────────────────────────────────────────────────
// Crane — telescopic boom calibration & load-chart lookup
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Planar boom model used by BOTH the 3D rig and the HUD so that what you see is
 * what the readout says. The boom lies on top of its pivot pin, as on the machine, so its
 * axis passes `axisOffset` above the pin:
 *
 *   length(ext)   = Lret + ext · (Lmax − Lret)
 *   tipHeight     = pivotHeight + length · sin(luff) + axisOffset · cos(luff)
 *   radius        = length · cos(luff) − axisOffset · sin(luff) − reachOffset
 *
 * Two published figures pin the free parameters:
 *   • tip height, fully extended at the angle the chart draws = variant.tipHeightM → Lmax
 *   • reach of the standard boom, lowered and fully extended = the last row of its
 *     load chart (FC-15: 12.2 m, FC-21: 16.6 m, FE 250: 16.1 m) → reachOffset
 *
 * The leaflets measure reach from the FRONT AXLE, not from the boom pivot. The offset
 * solved here lands within 30 cm of the rig's own pivot-to-front-axle distance, and
 * reproduces the other arcs on both charts to about their printed ±5 % tolerance. The
 * retracted length is set so that the FC-21 reads 8.4 m high at +70° and 4.2 m out at 0°; the
 * FE 250 chart prints 8.8 m and 4.2 m.
 *
 * Pivot and retracted length of the other cranes are measured on the vector side views of
 * their leaflets. Where a chart prints the height of the head sheaves beside the boom height
 * (FE 210, FE 300), the sheaves pin the length and the top of the head is added to the reading.
 */
export interface BoomCalibration {
  pivotHeightM: number;
  axisOffsetM: number;
  retractedLengthM: number;
  maxLengthM: number;
  reachOffsetM: number;
  luffMinRad: number;
  luffMaxRad: number;
  /** Angle at which the chart draws the extended boom; the end of the luffing range on most. */
  tipRad: number;
  /** Top of the boom head above its sheaves, where the chart prints both. */
  headTopM: number;
  sections: 3 | 4;
}

/** Visual constants per crane (scene units are metres). The retracted length can differ between a 3-part and a 4-part boom. */
export const CRANE_RIG: Readonly<Record<CraneModelId, { pivotHeightM: number; axisOffsetM: number; retractedLengthM: number; retracted3M?: number }>> = {
  fc15: { pivotHeightM: 2.14, axisOffsetM: 0.35, retractedLengthM: 5.9 },
  fe150: { pivotHeightM: 1.97, axisOffsetM: 0.29, retractedLengthM: 6.5, retracted3M: 5.7 },
  fc21: { pivotHeightM: 2.22, axisOffsetM: 0.385, retractedLengthM: 6.4 },
  fe210: { pivotHeightM: 2.36, axisOffsetM: 0.36, retractedLengthM: 6.17 },
  // Its boom hangs under the pin, between the cheeks of the turning upper part.
  fex360: { pivotHeightM: 2.97, axisOffsetM: -0.14, retractedLengthM: 6.5 },
  fe250: { pivotHeightM: 2.4, axisOffsetM: 0.415, retractedLengthM: 6.9 },
  fe300: { pivotHeightM: 1.97, axisOffsetM: 0.53, retractedLengthM: 6.93, retracted3M: 6.53 },
};

/** How far the 3D boom moves where the leaflet prints no luffing range. Never shown as a figure. */
const DRAWN_LUFFING = { minDeg: -7, maxDeg: 70 } as const;

export function calibrateBoom(spec: CraneSpec, variant: BoomVariant): BoomCalibration {
  const { pivotHeightM, axisOffsetM, retractedLengthM, retracted3M } = CRANE_RIG[spec.id];
  const { minDeg, maxDeg } = spec.boom.luffing ?? DRAWN_LUFFING;
  const angleOf = (v: BoomVariant) => (v.tipAtDeg ?? maxDeg) * DEG;
  const lengthFor = (v: BoomVariant) => ((v.sheaveHeightM ?? v.tipHeightM) - pivotHeightM - axisOffsetM * Math.cos(angleOf(v))) / Math.sin(angleOf(v));
  const standard = spec.boom.variants[0];
  const chart = spec.loadCharts.find((c) => c.id === standard.loadChartId)!;
  const boomReachM = Math.max(...chart.points.filter((p) => !p.flyJib).map((p) => p.reachM));
  return {
    pivotHeightM,
    axisOffsetM,
    retractedLengthM: variant.sections === 3 ? (retracted3M ?? retractedLengthM) : retractedLengthM,
    maxLengthM: lengthFor(variant),
    reachOffsetM: lengthFor(standard) - boomReachM,
    luffMinRad: minDeg * DEG,
    luffMaxRad: maxDeg * DEG,
    tipRad: angleOf(variant),
    headTopM: variant.tipHeightM - (variant.sheaveHeightM ?? variant.tipHeightM),
    sections: variant.sections,
  };
}

export const boomLength = (c: BoomCalibration, ext: number) =>
  lerp(c.retractedLengthM, c.maxLengthM, clamp(ext, 0, 1));

/** Boom tip relative to the pivot pin. */
export const boomTip = (c: BoomCalibration, luffRad: number, lengthM: number): [x: number, y: number] => rotate([lengthM, c.axisOffsetM], luffRad);

/**
 * Extension of each telescopic section for a normalised boom extension 0..1.
 * 4-part: sections 2 & 3 are hydraulically synchronized, the 4th is power-extended
 * afterwards. 3-part: sections 2 & 3 synchronized.
 */
export function sectionExtensions(c: BoomCalibration, ext: number, out: number[]): number[] {
  const travel = c.maxLengthM - c.retractedLengthM;
  const moving = c.sections - 1;
  const per = travel / moving;
  if (c.sections === 4) {
    const sync = clamp(ext / 0.667, 0, 1);
    const power = clamp((ext - 0.667) / 0.333, 0, 1);
    out[0] = sync * per;
    out[1] = sync * per;
    out[2] = power * per;
  } else {
    const sync = clamp(ext, 0, 1);
    out[0] = sync * per;
    out[1] = sync * per;
    out[2] = 0;
  }
  return out;
}

export interface LoadChartLookup {
  /** Rated capacity in tonnes, or NaN when the radius is beyond the published chart. */
  capacityT: number;
  /** Index of the chart row used (-1 when outside the chart). */
  row: number;
}

/**
 * Conservative load-chart reading: use the first published radius that is ≥ the
 * actual radius (never interpolate upward between rows). Radii below the first row
 * take the first row's capacity; radii beyond the last row are "outside chart".
 * Rows published for the fly-jib tip only count while the jib is fitted.
 */
export function lookupSWL(chart: LoadChart, radiusM: number, flyJib = false): LoadChartLookup {
  const pts = chart.points;
  const r = radiusM - 1e-3;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].flyJib && !flyJib) continue;
    if (r <= pts[i].reachM) return { capacityT: pts[i].capacityT, row: i };
  }
  return { capacityT: Number.NaN, row: -1 };
}

export interface LoadTableLookup {
  /** Rated capacity in tonnes, or NaN where the table gives none. */
  capacityT: number;
  row: number;
  col: number;
}

/**
 * Conservative reading of a table by boom length: the next longer boom and the next larger
 * radius, never a value in between. Closer in than the first figure of a column, that figure
 * counts. `jib` is the column for the fly jib, if the table has one and it is fitted.
 */
export function lookupTable(table: LoadTable, lengthM: number, radiusM: number, jib = false): LoadTableLookup {
  const boomColumns = table.lengthsM.filter((_, i) => !/jib/i.test(table.heads?.[i] ?? '')).length;
  let col = jib && boomColumns < table.lengthsM.length ? boomColumns : table.lengthsM.findIndex((l) => lengthM <= l + 0.06);
  if (col < 0 || (!jib && col >= boomColumns)) col = boomColumns - 1;
  const row = table.rows.findIndex(([radius, ...t]) => typeof t[col] === 'number' && radiusM <= radius + 1e-3);
  return row < 0 ? { capacityT: Number.NaN, row: -1, col } : { capacityT: table.rows[row][col + 1]!, row, col };
}

/** Fly jib geometry (visual) — the jib tip becomes the hook point when fitted. */
export const FLY_JIB = { lengthM: 2.4, offsetRad: -12 * DEG } as const;

// ─────────────────────────────────────────────────────────────────────────────
// Backhoe — planar boom/dipper/bucket chain calibrated to the excavator table
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Coordinates in the dig plane: u = horizontal distance outward from the slew
 * centre, v = height above ground. Foot pin and boom are measured on the leaflet
 * drawing; the rest follows from the published figures of each dipper:
 *
 *   bucket radius   K = (working height − load-over height) / 2, because both are taken at
 *                   full height, with the bucket turned all the way up and all the way down
 *   bucket pin at full height = (reach at full height − K, load-over height + K)
 *   dipper length   from the ground reach of the fully stretched arm
 *
 * With these the table closes on itself: one pose gives three figures, and the bucket has
 * to turn by about the published rotation to get from one end to the other.
 */
export const BACKHOE_LINKS = {
  footU: 0.35,
  footV: 0.8,
  boom: 2.35,
} as const;

const MODES: readonly DipperMode[] = ['standard', 'retracted', 'extended'];
const perMode = <T>(f: (mode: DipperMode) => T) => Object.fromEntries(MODES.map((m) => [m, f(m)])) as Record<DipperMode, T>;

/** Bucket pin → teeth. */
export const BUCKET_LENGTH: Readonly<Record<DipperMode, number>> = perMode((m) => (FBL.dipper[m].maxWorkingHeightM - FBL.dipper[m].maxLoadOverHeightM) / 2);

/** Boom nose → bucket pin. */
export const DIPPER_LENGTH: Readonly<Record<DipperMode, number>> = perMode(
  (m) => Math.hypot(FBL.dipper[m].reachGroundToSlewCentreM - BACKHOE_LINKS.footU, BACKHOE_LINKS.footV) - BACKHOE_LINKS.boom - BUCKET_LENGTH[m],
);

/** How far the extendible dipper is out, 0..1. */
export const dipperExtension = (lengthM: number) =>
  clamp((lengthM - DIPPER_LENGTH.retracted) / (DIPPER_LENGTH.extended - DIPPER_LENGTH.retracted), 0, 1);

/**
 * Slew centre behind the rear wheel centre: 6.73 − 5.50 = 1.23 m. (The extendible
 * column gives 1.24 m extended and 1.34 m retracted; the standard machine is used.)
 */
export function backhoeSlewOffsetM(spec: BackhoeSpec): number {
  const s = spec.dipper.standard;
  return s.reachGroundToRearWheelCentreM - s.reachGroundToSlewCentreM;
}

export interface ArmAngles {
  /** Absolute boom angle (rad, 0 = horizontal outward). */
  boom: number;
  /** Absolute dipper angle. */
  dipper: number;
  /** Absolute bucket (teeth direction) angle. */
  bucket: number;
}

/**
 * Everything a pose needs to know about the fitted dipper. The rig eases one live
 * copy towards the selected dipper, so switching never jumps.
 */
export interface DipperState {
  lengthM: number;
  bucketM: number;
  reachGround: number;
  digDepth: number;
  /** Bucket pin at full height. */
  pinU: number;
  pinV: number;
  /** Bucket stops relative to the dipper (rad): the published rotation lies between them. */
  relMin: number;
  relMax: number;
}

export function dipperState(spec: BackhoeSpec, mode: DipperMode): DipperState {
  const f = spec.dipper[mode];
  const bucketM = BUCKET_LENGTH[mode];
  const pinU = f.reachFullHeightToSlewCentreM - bucketM;
  const pinV = f.maxLoadOverHeightM + bucketM;
  const high = solveTwoLink(pinU, pinV, BACKHOE_LINKS.boom, DIPPER_LENGTH[mode], { boom: 0, dipper: 0, bucket: 0 });
  // At full height the bucket opens until the teeth point straight up.
  const relMax = Math.PI / 2 - high.dipper;
  return {
    lengthM: DIPPER_LENGTH[mode],
    bucketM,
    reachGround: f.reachGroundToSlewCentreM,
    digDepth: f.maxDigDepthM,
    pinU,
    pinV,
    relMin: relMax - f.bucketRotationDeg * DEG,
    relMax,
  };
}

/** Move `live` towards `target` by the fraction `k` (1 = snap). */
export function easeDipper(live: DipperState, target: DipperState, k: number) {
  for (const key of Object.keys(live) as (keyof DipperState)[]) live[key] += (target[key] - live[key]) * k;
}

const tmpAngles: ArmAngles = { boom: 0, dipper: 0, bucket: 0 };

/** Elbow-up two-link IK placing the dipper nose (bucket pivot) at (wu, wv). */
export function solveTwoLink(wu: number, wv: number, l1: number, l2: number, out: ArmAngles): ArmAngles {
  const { footU, footV } = BACKHOE_LINKS;
  const x = wu - footU;
  const y = wv - footV;
  let r = Math.hypot(x, y);
  r = clamp(r, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
  const alpha = Math.atan2(y, x);
  const cosB = clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1);
  out.boom = alpha + Math.acos(cosB);
  const ex = l1 * Math.cos(out.boom);
  const ey = l1 * Math.sin(out.boom);
  out.dipper = Math.atan2(y - ey, x - ex);
  return out;
}

/**
 * Solve the chain so the bucket teeth reach (u, v) with a given bucket angle
 * RELATIVE to the dipper. Fixed-point iterate the absolute bucket angle.
 */
export function solveArm(u: number, v: number, bucketRel: number, d: DipperState, out: ArmAngles): ArmAngles {
  let phi = -Math.PI / 2;
  for (let i = 0; i < 14; i++) {
    solveTwoLink(u - d.bucketM * Math.cos(phi), v - d.bucketM * Math.sin(phi), BACKHOE_LINKS.boom, d.lengthM, tmpAngles);
    phi = tmpAngles.dipper + bucketRel;
  }
  out.boom = tmpAngles.boom;
  out.dipper = tmpAngles.dipper;
  out.bucket = phi;
  return out;
}

/** Solve the chain for teeth at (u, v) with an ABSOLUTE bucket angle. */
export function solveArmAbs(u: number, v: number, bucketAbs: number, d: DipperState, out: ArmAngles): ArmAngles {
  solveTwoLink(u - d.bucketM * Math.cos(bucketAbs), v - d.bucketM * Math.sin(bucketAbs), BACKHOE_LINKS.boom, d.lengthM, out);
  out.bucket = bucketAbs;
  return out;
}

/** Forward kinematics: bucket teeth position in the dig plane. */
export function armTip(a: ArmAngles, d: DipperState): { u: number; v: number } {
  const L = BACKHOE_LINKS;
  return {
    u: L.footU + L.boom * Math.cos(a.boom) + d.lengthM * Math.cos(a.dipper) + d.bucketM * Math.cos(a.bucket),
    v: L.footV + L.boom * Math.sin(a.boom) + d.lengthM * Math.sin(a.dipper) + d.bucketM * Math.sin(a.bucket),
  };
}

/**
 * u position that lets the bucket (teeth straight down) reach the dig depth with the
 * arm nearly stretched — the deepest point it can touch.
 */
export function maxDepthU(d: DipperState): number {
  const L = BACKHOE_LINKS;
  const reach = (L.boom + d.lengthM) * 0.995;
  const dv = d.digDepth - d.bucketM + L.footV;
  return L.footU + Math.sqrt(Math.max(reach * reach - dv * dv, 0.01));
}

/**
 * Loader arm, measured on the leaflet drawing. The published bucket pin height sets the
 * top of the lift; at the bottom the bucket lies flat on the ground.
 */
export const LOADER_LINKS = {
  pivotX: 0.12,
  pivotY: 1.8,
  armLength: 2.565,
  /** Bucket pin above its own cutting edge: 3.63 m pin height − 3.34 m load-over height. */
  pinAboveEdge: 0.29,
} as const;

const loaderAngle = (pinHeightM: number) => Math.asin(clamp((pinHeightM - LOADER_LINKS.pivotY) / LOADER_LINKS.armLength, -1, 1));
export const loaderMaxLiftRad = (spec: BackhoeSpec): number => loaderAngle(spec.loader.bucketPinHeightM);
export const loaderMinLiftRad = (): number => loaderAngle(LOADER_LINKS.pinAboveEdge + 0.01);

// ─────────────────────────────────────────────────────────────────────────────
// Planar linkages
// ─────────────────────────────────────────────────────────────────────────────

export type Point = readonly [x: number, y: number];

/** Where circles around `a` (radius ra) and `b` (radius rb) meet, on the left of a → b (or the right). */
export function circleJoint(a: Point, ra: number, b: Point, rb: number, side: 1 | -1 = 1): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(Math.hypot(dx, dy), 1e-6);
  const along = clamp((ra * ra - rb * rb + d * d) / (2 * d), -ra, ra);
  const h = Math.sqrt(Math.max(ra * ra - along * along, 0)) * side;
  return [a[0] + (dx * along - dy * h) / d, a[1] + (dy * along + dx * h) / d];
}

export const rotate = ([x, y]: Point, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
