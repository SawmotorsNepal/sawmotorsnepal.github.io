import { grouped, tidy } from '../lib/text';
import { COMPARE_ROWS } from './comparison';
import { craneModel, type CraneModelId, type CraneSpec } from './machines';
import { sameFigure, type Change } from './tractorComparison';

/** Rows of the comparison table that are listed under "What changes" in Chapter 1. */
const KEY_ROWS = [
  'Lifting capacity',
  'Operating weight',
  'Engine',
  'Power',
  'Transmission',
  'Turning radius',
  'Top speed',
  'Wheelbase',
  'Track',
  'Width',
  'Ground clearance',
  'Tyres',
  'Max height',
  'Max reach',
  'Boom luffing',
  'Slewing',
  'Hoist',
  'Electrical',
];

/** The crane that a buyer would weigh each one against: the same capacity in the other series, or the next one down. */
const BESIDE: Partial<Record<CraneModelId, CraneModelId>> = { fe150: 'fc15', fc21: 'fc15', fe210: 'fc21', fex360: 'fe210', fe250: 'fe210', fe300: 'fe250' };
export const craneBelow = (m: CraneSpec): CraneSpec | undefined => {
  const id = BESIDE[m.id];
  return id && craneModel(id);
};

/** Figures that differ between two cranes. */
export const craneChanges = (a: CraneSpec, b: CraneSpec): Change[] =>
  KEY_ROWS.flatMap((label) => {
    const row = COMPARE_ROWS.find((r) => r.label === label && r.crane);
    const from = row?.crane?.(a);
    const to = row?.crane?.(b);
    return to === undefined || to === '—' || sameFigure(from, to) ? [] : [{ label, from: tidy(from ?? '—'), to: tidy(to) }];
  });

/** Short table of the cranes in Chapter 4, one line per crane; units stand in the heading. */
export const CRANE_DRIVE_ROWS: readonly { label: string; unit: string; value: (m: CraneSpec) => string }[] = [
  { label: 'Lift', unit: 'T', value: (m) => String(m.capacityT) },
  { label: 'Gears', unit: 'F+R', value: (m) => `${m.transmission.forwardSpeeds}+${m.transmission.reverseSpeeds}` },
  { label: 'Speed', unit: 'km/h', value: (m) => String(m.performance.topSpeedKmh) },
  { label: 'Turning', unit: 'm', value: (m) => String(m.steering.turningRadiusM) },
  { label: 'Weight', unit: 'kg', value: (m) => grouped(m.operatingWeightKg) },
];
