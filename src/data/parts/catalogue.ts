import type { TractorModelId } from '../tractors';
import ng from './ng.json';

/**
 * ACE's parts catalogue of the NG tractors (DI-305 NG, DI-854 NG, DI-350 NG, DI-450 NG,
 * DI-550 NG, DI-6565), read by tools/parts/catalogue.py. Rows are printed as in the catalogue;
 * only the names are written in sentence case and sure abbreviations written out.
 */

/** Quantity columns of the catalogue, in its order. */
export const CATALOGUE_MODELS = ng.models as readonly CatalogueModel[];
export type CatalogueModel = Extract<TractorModelId, 'di305' | 'di854' | 'di350' | 'di450' | 'di550' | 'di6565'>;
export const isCatalogueModel = (id: string): id is CatalogueModel => (CATALOGUE_MODELS as readonly string[]).includes(id);

export type AreaId =
  | 'engine'
  | 'cooling'
  | 'electrical'
  | 'clutch'
  | 'gearbox'
  | 'rear-axle'
  | 'brakes'
  | 'hydraulics'
  | 'lift'
  | 'steering'
  | 'controls'
  | 'body'
  | 'front-axle'
  | 'front-axle-4wd'
  | 'linkage'
  | 'wheels';

/** The areas of a tractor, front to back, with what a customer looks for in each. */
export const TRACTOR_AREAS: readonly { id: AreaId; name: string; hint: string }[] = [
  { id: 'engine', name: 'Engine', hint: 'Block, crankshaft, cylinder head, valves, lubrication, fuel injection' },
  { id: 'cooling', name: 'Cooling, air and exhaust', hint: 'Water pump, fan, radiator, air cleaner, silencer' },
  { id: 'electrical', name: 'Electrical', hint: 'Starter, alternator, belt, lamps, switches, wiring' },
  { id: 'clutch', name: 'Clutch', hint: 'Clutch plates, pressure plate, release bearing' },
  { id: 'gearbox', name: 'Gearbox', hint: 'Shafts, gears, shifter rods and levers, housing' },
  { id: 'rear-axle', name: 'Rear axle and differential', hint: 'Crown wheel and pinion, differential, bull gears, axle shafts' },
  { id: 'brakes', name: 'Brakes', hint: 'Brake discs, liners, actuators' },
  { id: 'hydraulics', name: 'Hydraulic pump and valves', hint: 'Gear pump, suction strainer, control valve, pipes' },
  { id: 'lift', name: 'Hydraulic lift', hint: 'Rear cover, response valve, control sector, rock shaft' },
  { id: 'steering', name: 'Steering', hint: 'Steering box or unit, steering wheel, drop arm' },
  { id: 'controls', name: 'Dashboard and controls', hint: 'Dashboard, pedals, throttle' },
  { id: 'body', name: 'Bonnet, fenders and fuel tank', hint: 'Bonnet, grille, fenders, fuel tank, canopy' },
  { id: 'front-axle', name: 'Front axle, 2WD', hint: 'Axle beam, brackets, king pins, hubs' },
  { id: 'front-axle-4wd', name: 'Front axle, 4WD', hint: 'Driven front axle, reducers, steering cylinder' },
  { id: 'linkage', name: 'Three-point linkage', hint: 'Lower links, top link, lift rods, stabilisers' },
  { id: 'wheels', name: 'Wheels and tyres', hint: 'Rims, tyres, tubes, wheel nuts' },
];

/** Versions in one area: which of them a tractor has depends on how it was ordered. */
export const GROUPS: Readonly<Record<string, string>> = {
  single: 'Single clutch',
  dual: 'Dual clutch',
  dry: 'Dry brakes',
  wet: 'Oil immersed brakes',
  manual: 'Mechanical steering',
  power: 'Power steering',
  'lift-1200': 'Lift for 1,200 kg',
  'lift-1200-ah': 'Lift for 1,200 kg (A.H.)',
  'lift-1800': 'Lift for 1,800 kg',
  'lift-1800-ah': 'Lift for 1,800 kg (A.H.)',
  'axle-354': '4WD front axle, 354 model',
  'axle-554': '4WD front axle, 554 model',
  'axle-other': '4WD front axle, other model',
};

/** One row of the catalogue. */
export interface PartRow {
  /** Number in the drawing ("12", "14A", "1.3"). */
  no: string;
  /** ACE's part number, as printed. */
  number: string;
  name: string;
  /** Quantity per tractor, in the order of CATALOGUE_MODELS. */
  qty: readonly number[];
  remark: string;
  /** "Interchangeability" and "cut off number" columns of the catalogue. */
  interchange: string;
  cutOff: string;
}

export interface Assembly {
  id: string;
  /** Page of the catalogue. */
  page: number;
  name: string;
  area: AreaId;
  group?: string;
  drive?: '2wd' | '4wd';
  /** Page whose drawing shows it (public/parts/ng/<drawing>.webp). */
  drawing: number;
  /** Title as the catalogue prints it. */
  title: string;
  note?: string;
  rows: readonly PartRow[];
}

type RawRow = [string, string, string, number[], string, string, string];
export const ASSEMBLIES: readonly Assembly[] = (ng.assemblies as unknown as (Omit<Assembly, 'rows'> & { rows: RawRow[] })[]).map((a) => ({
  ...a,
  rows: a.rows.map(([no, number, name, qty, remark, interchange, cutOff]) => ({ no, number, name, qty, remark, interchange, cutOff })),
}));

export const assemblyById = (id: string): Assembly | undefined => ASSEMBLIES.find((a) => a.id === id);

/** Quantity of a row on one tractor; 0 = the tractor does not use it. */
export const qtyOn = (row: PartRow, model: CatalogueModel): number => row.qty[CATALOGUE_MODELS.indexOf(model)] ?? 0;

/** The assemblies of one tractor, with only the rows it uses. A drive leaves out the other drive's. */
export function assembliesOf(model: CatalogueModel, drive?: '2wd' | '4wd'): Assembly[] {
  return ASSEMBLIES.flatMap((a) => {
    if (drive && a.drive && a.drive !== drive) return [];
    const rows = a.rows.filter((r) => qtyOn(r, model) > 0);
    return rows.length ? [{ ...a, rows }] : [];
  });
}

/** "Please ask us": part numbers that are misprinted in the catalogue (one digit short). */
export const doubtful = (number: string): boolean => !/^\d{12}$/.test(number) && !/^[A-Z]{2,}/.test(number);

/** Drawing files of an assembly. */
export const drawingOf = (a: Pick<Assembly, 'drawing'>) => ({ picture: `/parts/ng/${a.drawing}.webp`, data: `/parts/ng/${a.drawing}.json` });

/** Outlines and numbers of a drawing (public/parts/ng/<page>.json). */
export interface DrawingData {
  w: number;
  h: number;
  /** Per part: its outlines, as flat lists of x, y. */
  pieces: readonly (readonly (readonly number[])[])[];
  /** Printed number, place, index of the part it points to (−1: none), pointer from the number to the part. */
  numbers: readonly [text: string, x: number, y: number, piece: number, line: readonly [number, number, number, number] | null][];
}
