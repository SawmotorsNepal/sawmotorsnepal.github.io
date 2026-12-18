import { grouped, tidy } from '../lib/text';
import { AIR_CLEANER, enginePower, engineTorque, ptoTorque } from './tractorChapters';
import {
  ALL_TRACTORS,
  diameters,
  DRIVE_LABEL,
  driveFor,
  drivesOf,
  figuresOf,
  frontTyres,
  gearsText,
  leftRight,
  liftText,
  rearTyres,
  reverseText,
  span,
  speedNote,
  weightText,
  type DriveFigures,
  type DriveType,
  type TractorModel,
} from './tractors';

type Value = (m: TractorModel, f: DriveFigures) => string | undefined;

export interface TractorRow {
  group: string;
  label: string;
  value: Value;
  /** Listed under "What changes" in Chapter 1. */
  key?: true;
}

const NB = ' ';
export const NONE = '—';
const mm = (n: number | undefined) => (n === undefined ? undefined : `${grouped(n)}${NB}mm`);
const litres = (n: number | undefined) => (n === undefined ? undefined : `${n}${NB}L`);

/** Every row of the tractor table. A value left out means the leaflet does not print it. */
export const TRACTOR_ROWS: readonly TractorRow[] = [
  { group: 'Engine', label: 'Power', value: (m) => enginePower(m.engine), key: true },
  { group: 'Engine', label: 'Max torque', value: (m) => engineTorque(m.engine), key: true },
  { group: 'Engine', label: 'Engine', value: (m) => `${m.engine.make} ${m.engine.model}${m.engine.coldStartKit ? ' (cold start kit optional)' : ''}` },
  { group: 'Engine', label: 'Cylinders', value: (m) => String(m.engine.cylinders), key: true },
  { group: 'Engine', label: 'Aspiration', value: (m) => m.engine.aspiration, key: true },
  { group: 'Engine', label: 'Bore / stroke', value: (m) => `${m.engine.boreMm} / ${m.engine.strokeMm}${NB}mm` },
  { group: 'Engine', label: 'Displacement', value: (m) => `${grouped(m.engine.displacementCc)}${NB}cc`, key: true },
  { group: 'Engine', label: 'Idle speed', value: (m) => m.engine.idle && `${m.engine.idle} rpm` },
  { group: 'Engine', label: 'Air cleaner', value: () => AIR_CLEANER },

  { group: 'Transmission', label: 'Clutch', value: (m) => m.clutch, key: true },
  { group: 'Transmission', label: 'Gearbox', value: (m) => gearsText(m), key: true },
  { group: 'Transmission', label: 'Type', value: (m) => m.gears?.type },
  { group: 'Transmission', label: 'Forward speed', value: (m) => speedNote(m), key: true },
  { group: 'Transmission', label: 'Reverse speed', value: (m) => reverseText(m) },
  { group: 'Transmission', label: 'Final drive', value: (m) => m.finalDrive },
  { group: 'Transmission', label: 'Differential lock', value: (m) => m.diffLock },
  { group: 'Transmission', label: 'Front axle', value: (m) => m.frontAxle },

  { group: 'Lift & PTO', label: 'Lift capacity', value: (m) => liftText(m), key: true },
  { group: 'Lift & PTO', label: 'Draft control', value: (m) => m.hydraulics.draftControl },
  { group: 'Lift & PTO', label: 'Three-point linkage', value: (m) => m.hydraulics.linkage },
  { group: 'Lift & PTO', label: 'Spool valves', value: (m) => m.hydraulics.spoolValves },
  { group: 'Lift & PTO', label: 'Auxiliary circuit', value: (m) => m.hydraulics.auxiliary, key: true },
  { group: 'Lift & PTO', label: 'Pump', value: (m) => (m.hydraulics.pumpLpm ? `${m.hydraulics.pumpLpm}${NB}lpm, ${m.hydraulics.system?.toLowerCase()}` : undefined) },
  { group: 'Lift & PTO', label: 'PTO speed', value: (m) => `${m.pto.speeds}${NB}rpm`, key: true },
  { group: 'Lift & PTO', label: 'PTO power', value: (m) => (m.pto.hp ? `${m.pto.hp}${NB}HP` : undefined) },
  { group: 'Lift & PTO', label: 'PTO torque', value: (m) => ptoTorque(m) },
  { group: 'Lift & PTO', label: 'PTO shaft', value: (m) => (m.pto.splines ? `${m.pto.splines} splines` : undefined) },
  { group: 'Lift & PTO', label: 'PTO control', value: (m) => m.pto.actuation },

  { group: 'Steering & brakes', label: 'Steering', value: (_, f) => f.steering, key: true },
  { group: 'Steering & brakes', label: 'Brakes', value: (m) => m.brakes.service, key: true },
  { group: 'Steering & brakes', label: 'Parking brake', value: (m) => m.brakes.parking },
  { group: 'Steering & brakes', label: 'Turning circle, with brakes', value: (_, f) => leftRight(f.turningMm.withBrakes) },
  { group: 'Steering & brakes', label: 'Turning circle, without brakes', value: (_, f) => leftRight(f.turningMm.withoutBrakes) },

  { group: 'Size & weight', label: 'Weight', value: (_, f) => weightText(f), key: true },
  { group: 'Size & weight', label: 'Wheelbase', value: (_, f) => mm(f.wheelbaseMm), key: true },
  { group: 'Size & weight', label: 'Length', value: (_, f) => mm(f.lengthMm) },
  { group: 'Size & weight', label: 'Width', value: (_, f) => mm(f.widthMm) },
  { group: 'Size & weight', label: 'Height', value: (_, f) => `${mm(f.heightMm)}${f.heightNote ? ` (${f.heightNote})` : ''}` },
  { group: 'Size & weight', label: 'Ground clearance', value: (_, f) => mm(f.clearanceMm), key: true },
  { group: 'Size & weight', label: 'Front track', value: (_, f) => f.trackMm && span(f.trackMm.front) },
  { group: 'Size & weight', label: 'Rear track', value: (_, f) => f.trackMm && span(f.trackMm.rear) },
  { group: 'Size & weight', label: 'Front tyres', value: (_, f) => frontTyres(f), key: true },
  { group: 'Size & weight', label: 'Rear tyres', value: (_, f) => rearTyres(f), key: true },

  { group: 'Capacities', label: 'Fuel tank', value: (m) => litres(m.fuelTankL), key: true },
  { group: 'Capacities', label: 'Engine oil', value: (m) => litres(m.engineOilL) },
  { group: 'Capacities', label: 'Steering system', value: (_, f) => litres(f.steeringOilL) },
  { group: 'Capacities', label: 'Hydraulic + transmission', value: (_, f) => (f.hydraulicOilL === undefined ? undefined : `${litres(f.hydraulicOilL)}${f.hydraulicOilNote ? ` (${f.hydraulicOilNote})` : ''}`) },

  { group: 'Electrical', label: 'Battery', value: (m) => m.electrical.battery },
  { group: 'Electrical', label: 'Alternator', value: (m) => m.electrical.alternator },
  { group: 'Electrical', label: 'Trailer socket', value: (m) => m.electrical.socket },
  { group: 'Electrical', label: 'Control valve (DCV)', value: (m) => m.electrical.dcv },

  { group: 'Equipment', label: 'Station', value: (m) => ({ open: 'Open seat', canopy: 'Canopy', cabin: 'Closed cabin with HVAC' })[m.look.station], key: true },
  { group: 'Equipment', label: 'ROPS', value: (m) => m.rops },
  { group: 'Equipment', label: 'Seat', value: (m) => m.seat },
  { group: 'Equipment', label: 'Trailer hitch', value: (m) => m.trailerHitch },
  { group: 'Equipment', label: 'Front tow hook', value: (m) => m.towHook },
  { group: 'Equipment', label: 'Fuel gauge', value: (m) => m.fuelGauge },
  { group: 'Equipment', label: 'Front weight', value: (_, f) => f.frontWeight },
  { group: 'Equipment', label: 'Rear weight', value: (m) => m.rearWeight },
  { group: 'Equipment', label: 'Features', value: (m) => m.features?.join(' · ') },
  { group: 'Equipment', label: 'Suited for', value: (m) => m.suitableFor?.join(' · ') },
];

/** One cell. Where 2WD and 4WD differ, it has a line for each; `only` keeps to one drive. */
export function tractorCell(row: TractorRow, m: TractorModel, only?: DriveType): string {
  const drives = only && m.drives[only] ? [only] : drivesOf(m);
  const values = drives.map((d) => row.value(m, figuresOf(m, d)) ?? NONE);
  if (values.every((v) => v === values[0])) return tidy(values[0]);
  return tidy(drives.map((d, i) => `${DRIVE_LABEL[d]}: ${values[i]}`).join('\n'));
}

export interface Change {
  label: string;
  from: string;
  to: string;
}

/** The next model down the range, or none for the smallest. */
export const modelBelow = (m: TractorModel): TractorModel | undefined => ALL_TRACTORS[ALL_TRACTORS.indexOf(m) - 1];

/**
 * The leaflets write one thing in several ways: "7.50-16" and "7.50x16", "dual" and "double"
 * clutch, "intercooler" and "CAC". The page shows each as printed, but none of that is a
 * difference between two tractors.
 */
const meaning = (v: string) =>
  v
    .toLowerCase()
    .replace(/\u2060/g, '')
    .replace(/,\s*\d+\s*pr\b/g, '')
    .replace(/(\d)\s*[x-]\s*(?=\d)/g, '$1x')
    .replace(/(\.\d*?)0+(?!\d)/g, '$1')
    .replace(/double clutch/g, 'dual clutch')
    .replace(/oil immersed disc/g, 'oil immersed')
    .replace(/\bcac\b/g, 'intercooler')
    .replace(/[(),/\s]+/g, ' ')
    .trim();

export const sameFigure = (a: string | undefined, b: string | undefined): boolean => a === b || (a !== undefined && b !== undefined && meaning(a) === meaning(b));

/** Figures that differ between two models, each with the same drive where both have it. */
export function changesBetween(a: TractorModel, b: TractorModel, drive: DriveType): Change[] {
  const fa = figuresOf(a, driveFor(a, drive));
  const fb = figuresOf(b, driveFor(b, drive));
  return TRACTOR_ROWS.flatMap((row) => {
    if (!row.key) return [];
    const from = row.value(a, fa);
    const to = row.value(b, fb);
    return to === undefined || sameFigure(from, to) ? [] : [{ label: row.label, from: tidy(from ?? NONE), to: tidy(to) }];
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Short tables of one class, for the chapter panels: units stand in the row heading
// ─────────────────────────────────────────────────────────────────────────────

export interface ClassRow {
  label: string;
  value: Value;
}

export const WORK_ROWS: readonly ClassRow[] = [
  { label: 'Lift, kg', value: (m) => m.hydraulics.liftKg?.map(grouped).join(' / ') },
  { label: 'PTO, rpm', value: (m) => m.pto.speeds.split(',')[0].replace(/ /g, '') },
  { label: 'Aux. circuit', value: (m) => m.hydraulics.auxiliary?.split(' (')[0].replace(/ /g, '') },
  { label: 'Rear tyres', value: (_, f) => f.tyres.rear },
];

export const DRIVE_ROWS: readonly ClassRow[] = [
  { label: 'Gears', value: (m) => m.gears && `${m.gears.forward}F+${m.gears.reverse}R` },
  { label: 'Top speed, km/h', value: (m) => m.speed?.max },
  { label: 'Turning circle, m', value: (_, { turningMm: { withBrakes: d } }) => d && (d.radiusM ? diameters(d) : String(d.l / 1000)) },
  { label: 'Wheelbase, mm', value: (_, f) => grouped(f.wheelbaseMm) },
  { label: 'Weight, kg', value: (_, f) => grouped(f.weightKg) },
];
