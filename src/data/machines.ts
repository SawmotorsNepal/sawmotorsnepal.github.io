/**
 * FORMA machine dataset — the single source of truth for every figure rendered in
 * the UI, the live HUD telemetry, the load-chart lookups and the procedural rigs.
 *
 * All values are checked against the FORMA leaflets, which outrank every other source:
 * "Forma FC-15.pdf", "leaflet Forma FC-21.pdf" (FC21/04/24), "Leaflet-FE-250-6-5-26.pdf"
 * (FE250/05/26), "soil compactor_landscape_18March.pdf" and, for the backhoe, "Forma Backhoe
 * Loader.pdf" (FBL100&96/08/25), which supersedes "Forma Backhoe 4x4_18March.pdf" (FBL96/02/24).
 * The FE 150, FE 210, FE 300, FEX 360 and FETC 800 come from the leaflets on FORMA's own
 * website (FE150/02/26, FE210/02/26, FE300/02/26, FEX 360 BS-III of March 2026, FETC800/02/26).
 * Nothing in the rest of the codebase should hard-code a spec figure: import it from here.
 *
 * Where the written project brief and the leaflets disagree, the leaflet
 * value is used:
 *  - FC-21, 3-part boom, 4.7 m reach: 6.0 T (brief: 5.0 T)
 *  - FC-21 engine: "Turbo Charged" (brief: "cooled turbocharged")
 *  - Rear-view camera, front outriggers and rotating beacon are STANDARD equipment on
 *    both cranes (brief: optional)
 *  - Self-adjusting hook block and wheel guards are listed under SAFETY
 *  - FC-15 18.9 m boom and FC-21 3-part boom are OPTIONAL equipment
 *  - FC-15 load chart: the 15.3 m / 0.5 T point is the fly-jib tip (18.6 m height)
 *  - Tyre codes: the brief dropped separators ("11.00 x 2016 PR", "16.9028-12 PR")
 *
 * FE 250, what its leaflet does NOT print and the site therefore does not state: the luffing
 * range, an after-treatment system, an ECU, a ROPS cabin, a rear-view camera, fork and ram
 * attachments. The fourth boom part is "power extended" in the table and "manual" on the load
 * chart. FE 150 and FE 210 are other machines than the FC-15 and FC-21: Tata engines, other
 * gears, speeds and booms.
 *
 * Open questions in the leaflets of 2026, for FORMA:
 *  - FE 150 engine: "101 HP" stands twice (specification and page 3), but the line "Rated Power"
 *    prints 55 HP (41 kW) at 2000 RPM. The site shows 101 HP and names the other line.
 *  - FE 150 tyres are not assigned to the axles; the side view draws the two 14.00 x 25 at the rear.
 *  - FE 210: the 4th boom part is "power extended" in the table and "manual" on the chart.
 *  - FE 300 engine model: H4C413022 in the table, H4C5413022 on page 3. The table is used.
 *  - FEX 360 slew chart: the column "17.1" is the boom with the manual extension open; measured on
 *    the drawing that hook hangs 18.3 m from the pin.
 *  - FETC 800: the load table heads its fourth column "28.78 M"; the range diagram and the even steps
 *    between the lengths say 25.78, which is used. Tail radius 4180 on the side view, 4020 on the plan.
 * The creep speed is printed for the FC-15, FC-21 and FE 250 only, a man basket not for the new ones.
 *
 * Backhoe figures that changed between the 02/24 leaflet and 08/25:
 *  - Operating weight 8,190 kg (4WD) → 8,040 kg
 *  - Vertical stabilizer legs replace the swing-out ones, so the old stabilizer widths
 *    (3,940 mm at ground, 3,490 mm fully open) no longer describe the machine
 *  - Main pump flow 118 / 140 → 118 / 145 lpm; relief pressure 210 → 225 bar
 *  - The standard dipper is now published, and the extendible one is an option
 *  - Extendible dipper, retracted / extended:
 *      dig depth 4,190 / 5,410 → 4.00 / 5.00 m
 *      reach to tyre centre 6,750 / 7,872 → 6.74 / 7.74 m
 *      reach to slew centre 5,405 / 6,528 → 5.40 / 6.50 m
 *      reach at full height 2,599 / 3,420 → 2.88 / 3.80 m
 *      working height 5,500 / 6,374 → 5.48 / 6.30 m
 *      load-over height 3,750 / 4,628 → 3.82 / 4.64 m
 *      bucket rotation 172° → 185°; side reach 4,882 / 6,005 → 5.81 / 6.81 m
 *  - Cabin ROPS → ROPS & FOPS; Marketing H.Q. Surajkund → New Delhi (no fax printed)
 * Only in 02/24, not contradicted, so kept: 6-in-1 bucket, rock breaker, the 0.09 / 0.12 /
 * 0.30 m³ buckets, 14.00 x 25 tyres, telematics, travel length & clearance and the
 * 2,270 mm rear width.
 * Open questions in 08/25 itself:
 *  - Excavator bucket: 0.24 m³ in the table, 0.18 m³ on the cover. Both are stored.
 * Settled by the FBL 100 leaflet of 05/26: the "5600 kgf" that 08/25 prints on the row for reach
 * to the stabilizer is the bucket tearout force with the extendible dipper.
 *
 * Soil compactor: cells of the leaflet's weights table slipped one row up in three places.
 * They are stored on the rows they belong to, which arithmetic confirms:
 *  - Static linear load = drum module weight ÷ drum width (213 cm). Cut to two decimals
 *    that gives 30.51, 30.98, 34.74, 34.74, 35.68 and 39.43 kg/cm: the six printed numbers
 *    (30.52 is the first one rounded). Both 34.74s stand on the "Tyre Module Weight" row.
 *  - Tyre module weight = operating weight − drum module weight: 4,500 kg on every FSD 115
 *    and 4,600 kg on every FSD 124.
 *  - FSD 115 PD therefore has the same pads as the FSD 124 PD: 120 pads, 100 high, 146 area.
 *  - The frequency row prints "cm²", the unit of the pad area; page 3 gives it in Hz.
 * A leaflet of 05/26 shows the compactor with a Kirloskar engine (105 HP, BS-III). SAW Motors has
 * not confirmed that version yet, so the Mahindra engine stays.
 * Open questions for FORMA: units of pad height (shown as mm) and working/travel speed
 * (printed as "0-29"; shown as km/h), and whether the FSD 115 DD climbs 45 % or 55 % (the
 * cell border is off; like the FSD 124 DD it is listed with the pad foot drum).
 */

import { grouped } from '../lib/text';
import { TRACTOR_ORDER, TRACTORS, type TractorId, type TractorModelId, type TractorSpec } from './tractors';

/** The FORMA products. Like a power class of the tractors, the cranes hold several models. */
export type FormaId = 'crane' | 'fetc' | 'fbl' | 'fsd';
export type CraneModelId = 'fc15' | 'fe150' | 'fc21' | 'fe210' | 'fex360' | 'fe250' | 'fe300';
export type ProductId = FormaId | TractorId;
/** A model within a product: one of the cranes, or a tractor of a power class. */
export type ModelId = CraneModelId | TractorModelId;
export type MachineKind = 'crane' | 'truck' | 'backhoe' | 'compactor' | 'tractor';

/** Shared by every machine. */
export interface MachineIdentity {
  name: string;
  model: string;
  /** Model on narrow screens, where four machines share the top bar. */
  short: string;
  /** Line under the model in the top bar. */
  type: string;
  title: string;
  tagline: string;
}

export interface EngineSpec {
  /** Short label for chips/cards, e.g. "Volvo Eicher E483 CRDi". */
  label: string;
  make: string;
  model: string;
  emission: string;
  description: string;
  /** Left out where the leaflet does not give the number. */
  cylinders?: number;
  cooling: string;
  powerHp: number;
  powerKw?: number;
  ratedRpm?: number;
  maxTorqueNm?: number;
  maxTorqueRpm?: number;
  /** After Treatment System (ATS): fitted, or only with the optional engine. */
  afterTreatment?: 'standard' | 'option';
  /** Variant this engine defines (backhoe only). */
  variant?: string;
  /** Where the leaflet contradicts itself or leaves something open. */
  note?: string;
}

export interface TyreSpec {
  position: string;
  size: string;
  /** Size code exactly as written in the source spec sheet. */
  asWritten: string;
  count?: number;
  /** Nominal geometry used by the procedural rig (derived from the size code). */
  rig: { diameterM: number; widthM: number };
}

export interface LoadChartPoint {
  reachM: number;
  capacityT: number;
  /** The leaflet draws this point at the fly-jib tip, so it needs the jib fitted. */
  flyJib?: boolean;
}

export interface LoadChart {
  id: string;
  label: string;
  /** Boom height the chart is published for. */
  boomHeightM: number;
  points: readonly LoadChartPoint[];
}

/**
 * A load table by boom length, as truck cranes have it: one row per radius, one column per
 * length, in tonnes. A gap is null; the gaps after the last figure are left out.
 */
export interface LoadTable {
  id: string;
  label: string;
  /** Where the radius is measured from. */
  from: string;
  lengthsM: readonly number[];
  /** Equipment that a column needs: "Fly jib". */
  heads?: readonly (string | undefined)[];
  rows: readonly (readonly [radiusM: number, ...tonnes: (number | null)[]])[];
  notes: readonly string[];
}

export interface BoomVariant {
  id: string;
  label: string;
  description: string;
  sections: 3 | 4;
  /** Published boom height. */
  tipHeightM: number;
  /** Height of the head sheaves on the same chart, where it is printed beside the boom height. */
  sheaveHeightM?: number;
  /** Boom angle at which the chart draws this height, where it is not the end of the luffing range. */
  tipAtDeg?: number;
  heightNote?: string;
  /** Listed under "Optional equipment" on the leaflet. */
  optional?: boolean;
  loadChartId: string;
  /** Works on its outriggers and turns its boom: the load table of the slewing duty applies. */
  slews?: boolean;
}

/** A crane whose upper part turns on a ring. */
export interface Slewing {
  /** "360° continuous". */
  range: string;
  superstructure: string;
  drive: string;
  outriggers: { front: string; rear: string };
  /** Place of the jacks with all beams out: distance across, then ahead of and behind the slewing centre. */
  baseM: { width: number; front: number; rear: number };
  table: LoadTable;
}

export interface CraneSpec extends MachineIdentity {
  kind: 'crane';
  id: CraneModelId;
  /** What sets it apart, in a few words without figures. */
  highlight: string;
  capacityT: number;
  operatingWeightKg: number;
  drive: string;
  engine: EngineSpec;
  optionalEngines: string[];
  transmission: {
    description: string;
    forwardSpeeds: number;
    reverseSpeeds: number;
    auxiliaryGearbox: string;
    clutch: string;
  };
  axles: { front: string; rear: string };
  steering: {
    description: string;
    articulationDeg: number;
    turningRadiusM: number;
    turningRadiusNote: string;
  };
  brakes: { service: string; parking: string };
  performance: {
    topSpeedKmh: number;
    topSpeedNote: string;
    creepSpeedKmh?: number;
    gradeabilityPct: number;
    gradeabilityNote: string;
  };
  dimensions: {
    wheelbaseMm: number;
    /** One figure, or front and rear. Left out where the leaflet gives none. */
    wheelTrackMm?: number | readonly [front: number, rear: number];
    groundClearanceMm?: number;
    /** Overall width on the load-chart drawing. */
    overallWidthM: number;
    /** Height on the same drawing. */
    overallHeightM?: number;
    chartSchematicNote: string;
  };
  tyres: TyreSpec[];
  hydraulics: {
    pump: string;
    controlValve: string;
    filtration: string;
    cylinders: string[];
  };
  boom: {
    /** Left out where the leaflet gives no range. */
    luffing?: { minDeg: number; maxDeg: number };
    variants: BoomVariant[];
  };
  slewing?: Slewing;
  hoist: {
    winch: string;
    hookBlock: string;
    ropeFalls: string;
    ropeDiaMm: number;
    lineSpeedMpm: number;
    linePullT?: number;
  };
  loadCharts: LoadChart[];
  chartLimits: {
    flyJibMaxT: number;
    manualExtensionMaxT?: number;
    notes: string[];
  };
  electrical: string;
  /** The operator's place, in the words of the leaflet. */
  cabin: string;
  /** Readings of the instrument cluster. */
  cluster: readonly string[];
  safety: string[];
  standardEquipment: string[];
  optionalEquipment: string[];
}

/** Capacity with the lattice jib, in kg: by boom angle, for each jib length at 0°, 15° and 30° offset. */
export interface JibTable {
  lengthsM: readonly number[];
  offsetsDeg: readonly number[];
  rows: readonly (readonly [elevationDeg: number, ...kg: number[]])[];
}

/** Truck mounted crane: a road chassis with four axles and a slewing crane on top. */
export interface TruckCraneSpec extends MachineIdentity {
  kind: 'truck';
  id: 'fetc';
  capacityT: number;
  operatingWeightKg: number;
  axleLoadsKg: { front1: number; front2: number; rear: number };
  drive: string;
  chassis: string;
  driverCab: string;
  engine: EngineSpec;
  transmission: { description: string; forwardSpeeds: number; reverseSpeeds: number; clutch: string };
  brakes: { service: string; parking: string };
  topSpeedKmh: number;
  tyres: TyreSpec[];
  spareTyres: number;
  outriggers: { description: string; fifth: string; baseM: { width: number; length: number }; seconds: { out: number; in: number; down: number; up: number } };
  hydraulics: { pump: string; valves: string; derricking: string; telescoping: string };
  slewing: { range: string; ring: string; drive: string; rpm: readonly [number, number] };
  boom: { description: string; sections: 5; lengthsM: readonly number[]; luffing: { minDeg: number; maxDeg: number }; derrickingS: readonly [number, number]; telescopingS: number };
  hoist: { winch: string; hookBlock: string; ropeDiaMm: number; lineSpeedMpm: number };
  table: LoadTable;
  jib: JibTable;
  dimensions: {
    lengthMm: number;
    chassisLengthMm: number;
    widthMm: number;
    heightMm: number;
    deckHeightMm: number;
    /** Front overhang, then the distances from axle to axle, then the rear overhang. */
    axlesMm: readonly [number, number, number, number, number];
    trackFrontMm: number;
    trackRearMm: number;
    tailRadiusMm: number;
    approachDeg: number;
    departureDeg: number;
  };
  refill: { hydraulicTankL: number; fuelTankL: number };
  operatorCabin: string;
  safety: string[];
  optionalEquipment: string[];
}

/** The cranes as one product of the top bar: one category, several capacities. */
export interface CraneClass extends MachineIdentity {
  kind: 'crane';
  id: 'crane';
  models: readonly CraneSpec[];
}

/** The fitted arm: the fixed standard dipper, or the optional extendible one, in or out. */
export type DipperMode = 'standard' | 'retracted' | 'extended';

export interface DipperFigures {
  maxDigDepthM: number;
  reachGroundToRearWheelCentreM: number;
  reachGroundToSlewCentreM: number;
  reachFullHeightToSlewCentreM: number;
  maxWorkingHeightM: number;
  maxLoadOverHeightM: number;
  bucketRotationDeg: number;
  sideReachToCentreLineM: number;
}

export interface BackhoeSpec extends MachineIdentity {
  kind: 'backhoe';
  id: 'fbl';
  operatingWeightKg: number;
  maxSpeedKmh: number;
  drive: string;
  engines: EngineSpec[];
  transmission: {
    description: string;
    shuttle: string;
    forwardSpeeds: number;
    reverseSpeeds: number;
  };
  axles: { front: string; rear: string };
  steering: {
    description: string;
    turningRadiusWithoutBrakeM: number;
    turningRadiusWithBrakeM: number;
  };
  brakes: { service: string; parking: string };
  hydraulics: {
    mainPumpFlowLpm: readonly [number, number];
    reliefPressureBar: number;
  };
  electrical: string;
  refill: {
    hydraulicTankL: number;
    fuelTankL: number;
    engineOilL: number;
    transmissionAndTorqueConverterL: number;
    rearAxlePlanetaryL: number;
    differentialHousingL: number;
  };
  tyres: TyreSpec[];
  optionalTyres: TyreSpec;
  dimensions: {
    overallLengthM: number;
    overallHeightM: number;
    cabHeightM: number;
    wheelbaseM: number;
    groundClearanceM: number;
    slewGroundClearanceM: number;
    widthOverBucketM: number;
    /** Rear-view drawing: overall width across the machine. */
    rearWidthMm: number;
    trackFrontM: number;
    trackRearM: number;
  };
  loader: {
    bucketCapacityM3: number;
    payloadKg: number;
    breakoutForceKgf: number;
    dumpHeightAt40DegM: number;
    loadOverHeightM: number;
    bucketPinHeightM: number;
    reachAtGroundM: number;
    reachAtFullHeightDumpedM: number;
    digDepthBelowGroundM: number;
    maxReachAtFullHeightM: number;
    rollbackAtGroundDeg: number;
    dumpAngleDeg: number;
    /** Top of the raised bucket ("S" on the leaflet drawing). */
    fullOperatingHeightM: number;
  };
  dipper: Record<DipperMode, DipperFigures> & {
    totalTravelLengthMm: number;
    totalTravelClearanceMm: number;
  };
  excavator: {
    bucketCapacityM3: number;
    /** The same leaflet prints another capacity on its cover. */
    bucketCapacityCoverM3: number;
    /** Sideways travel of the king post on the rear frame. */
    kingPostTravelM: number;
    /** Published for the standard dipper only. */
    reachToStabilizerM: number;
    dipperTearoutKgf: number;
    /** Bucket tearout with the extendible dipper, from the leaflet of 05/26. */
    tearoutExtendibleKgf: number;
  };
  cabin: string;
  /** Short form for tables, e.g. "ROPS & FOPS". */
  cabinProtection: string;
  optionalEquipment: string[];
  excavatorBucketsM3: readonly number[];
}

export type CompactorModel = 'fsd115' | 'fsd124';
/** Smooth drum, smooth drum with its own drive motor, driven drum with pads. */
export type DrumType = 'std' | 'dd' | 'pd';
export type VibrationMode = 'high' | 'low';

export interface DrumFigures {
  operatingWeightKg: number;
  drumModuleKg: number;
  tyreModuleKg: number;
  staticLinearLoadKgCm: number;
  gradeabilityPct: number;
}

export interface VibrationFigures {
  amplitudeMm: number;
  frequencyHz: number;
  centrifugalKn: number;
  totalForceT: number;
}

export interface CompactorModelSpec {
  name: string;
  lengthMm: number;
  /** Thickness of the drum shell ("S" on the drawing). */
  drumShellMm: number;
  drums: Record<DrumType, DrumFigures>;
  vibration: Record<VibrationMode, VibrationFigures>;
}

export interface CompactorSpec extends MachineIdentity {
  kind: 'compactor';
  id: 'fsd';
  models: Record<CompactorModel, CompactorModelSpec>;
  drumNames: Record<DrumType, string>;
  drive: string;
  engine: EngineSpec;
  pads: { count: number; heightMm: number; areaCm2: number };
  /** Rubber buffers between drum and frame. */
  vibrationPads: number;
  steering: {
    description: string;
    articulationDeg: number;
    oscillationDeg: number;
    turningRadiusMm: readonly [number, number];
  };
  propulsion: {
    axle: string;
    speed: string;
    travel: string;
    vibration: string;
    steering: string;
    speedRanges: number;
  };
  brakes: { service: string; parking: string };
  dimensions: {
    /** Drum centre to rear axle. */
    wheelbaseMm: number;
    overallWidthMm: number;
    drumDiameterMm: number;
    drumWidthMm: number;
    /** To the top of the console, without the canopy. */
    heightMm: number;
    heightOverCanopyMm: number;
    groundClearanceMm: number;
    /** Frame beside the drum, per side. */
    sideOverhangMm: number;
  };
  tyres: TyreSpec[];
  electrical: string;
  refill: { fuelTankL: number; hydraulicTankL: number; sumpL: number; adBlueL: number; coolantL: number };
  cluster: string[];
  station: string[];
  structure: string[];
  optionalEquipment: string[];
}

/** One FORMA machine with its leaflet; they share one structure of engines and equipment. */
export type FormaSpec = CraneSpec | TruckCraneSpec | BackhoeSpec | CompactorSpec;
/** A product: an entry of the top bar, which may hold several models. */
export type MachineSpec = CraneClass | TruckCraneSpec | BackhoeSpec | CompactorSpec | TractorSpec;
/** What can stand on stage: the chosen crane instead of its class. */
export type StageSpec = FormaSpec | TractorSpec;

// ─────────────────────────────────────────────────────────────────────────────
// Brand
// ─────────────────────────────────────────────────────────────────────────────

export const BRAND = {
  name: 'FORMA',
  craneTagline: 'Lifting Dreams, Building Futures',
  backhoeTagline: 'Digging Innovation, Building Tomorrow',
  compactorTagline: 'Compact Your Way to Stability',
  /** Back page of the 08/25 leaflet. */
  promise: 'Strength You Can Trust',
  certification: 'ISO 9001 certified',
  exportRegions: ['Asia', 'Africa', 'CIS Countries', 'Latin America', 'Middle East'] as const,
  /** The same regions, as read in a sentence. */
  exportSentence: 'Asia, Africa, CIS Countries, Latin America and the Middle East',
  /** Back page of the newest leaflet (FE250/05/26). The 2024 ones still print Surajkund. */
  headquarters: {
    title: 'Marketing H.Q.',
    address: 'Plot No. 7, 2nd Floor, L.S.C., Pocket-H Market, Sarita Vihar, New Delhi - 110076, India',
    phone: '+91 9205687887',
    email: 'info@forma-international.com',
  },
} as const;

// These five safety points stand on every leaflet but that of the FEX 360. The other lists are
// those of the FC-15 and FC-21; the FE cranes have their own.
const CRANE_SAFETY = [
  'Hose failure protection',
  'Audio over-hoisting indication',
  'Safety brakes on hoist',
  'Self-adjusting hook block',
  'Front & rear wheel guards',
];

const CRANE_STANDARD_EQUIPMENT = [
  'ROPS fully enclosed wide-view cabin',
  'Front work lights',
  'Reflectors & rear-view mirror',
  'Tool kit',
  'Cabin fan',
  'Wiper motor',
  'Digital instrument cluster',
  'Rear-view camera',
  'Front outriggers',
  'Rotating beacon light',
];

/** Optional equipment common to both FC cranes; each spec adds its boom (and engines). */
const CRANE_OPTIONAL_EQUIPMENT = [
  'Fly jib (1.25 T max)',
  'Safe Load Indicator / LMI',
  'Over-hoist hydraulic cutoff',
  'Fire extinguisher',
  'Cabin front glass protector',
  'Helper / slinger seat',
  'Drag winch',
  'Spark arrestor',
  'Front & side proximity sensors',
  'Man basket attachment',
  'Fork attachment',
  'Ram attachment',
];

export const INSTRUMENT_CLUSTER_ITEMS = [
  'Fuel level',
  'Air pressure',
  'Oil pressure',
  'Coolant temp',
  'Engine RPM',
  'Speedometer',
  'Odometer',
  'Engine hour recorder',
  'Fault detector (P-codes)',
] as const;

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FC-15
// ─────────────────────────────────────────────────────────────────────────────

export const FC15: CraneSpec = {
  kind: 'crane',
  id: 'fc15',
  name: 'FORMA FC-15',
  model: 'FC-15',
  short: 'FC-15',
  type: '15 T crane',
  title: '15-Tonne 4x4 Nextgen Hydraulic Crane',
  tagline: BRAND.craneTagline,
  highlight: 'The compact one, with two other engines as an option',
  capacityT: 15,
  operatingWeightKg: 15525,
  drive: '4x4 (2/4 wheel drive)',
  engine: {
    label: 'Volvo Eicher E483 CRDi',
    make: 'Volvo Eicher',
    model: 'E483 CRDi',
    emission: 'CEV Stage IV',
    description: '4-cylinder, water-cooled, turbocharged diesel with Electronic Control Unit (ECU)',
    cylinders: 4,
    cooling: 'Water-cooled',
    afterTreatment: 'option',
    powerHp: 74,
    powerKw: 55,
    ratedRpm: 2200,
  },
  optionalEngines: [
    'Volvo Eicher 101 HP engine with ATS emission control',
    'Tata 49 HP engine',
  ],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 10,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Auxiliary gearbox with Hi/Low & 2WD/4WD selector',
    clutch: 'Heavy-duty single dry friction hydraulic clutch',
  },
  axles: {
    front: 'Rigidly mounted on chassis',
    rear: 'Mounted with 2 leaf springs',
  },
  steering: {
    description: 'Hydraulically operated steering wheel',
    articulationDeg: 40,
    turningRadiusM: 7.5,
    turningRadiusNote: 'approx., on outer rear wheels',
  },
  brakes: {
    service: 'Pneumatically operated dual-circuit brakes on front & rear wheels',
    parking: 'Pneumatically operated spring-actuated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 40,
    topSpeedNote: 'on even metaled road, without load',
    creepSpeedKmh: 1.3,
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 3800,
    wheelTrackMm: 1825,
    overallWidthM: 2.4,
    chartSchematicNote: 'Load chart drawing: 2.4 m width, 3.9 m base',
  },
  tyres: [
    { position: 'All wheels', size: '11.00 × 20, 16 PR', asWritten: '11.00 x 20 - 16 PR', count: 8, rig: { diameterM: 1.07, widthM: 0.28 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: '5-spool control valve with built-in relief valve',
    filtration: '100-mesh suction line strainer & 25-micron return line filter',
    cylinders: [
      'Two double-acting lift cylinders',
      'One double-acting extension cylinder',
      'Two double-acting steering cylinders',
    ],
  },
  boom: {
    luffing: { minDeg: -7, maxDeg: 70 },
    variants: [
      {
        id: 'fc15-power',
        label: '4-part · 15.5 m',
        description:
          '4-part slotted boom — 2 parts hydraulically operated & synchronized, 4th part power-extended',
        sections: 4,
        tipHeightM: 15.5,
        loadChartId: 'fc15-main',
      },
      {
        id: 'fc15-189',
        label: '4-part · 18.9 m',
        description: 'Optional 4-part slotted boom',
        sections: 4,
        tipHeightM: 18.9,
        optional: true,
        heightNote: 'The leaflet prints no separate load chart for this boom',
        loadChartId: 'fc15-main',
      },
    ],
  },
  hoist: {
    winch: 'Winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '4/6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 50,
  },
  loadCharts: [
    {
      id: 'fc15-main',
      label: '4-part boom + fly jib',
      boomHeightM: 15.5,
      points: [
        { reachM: 1.5, capacityT: 15.0 },
        { reachM: 1.9, capacityT: 11.7 },
        { reachM: 2.8, capacityT: 7.0 },
        { reachM: 3.9, capacityT: 5.5 },
        { reachM: 4.6, capacityT: 4.5 },
        { reachM: 5.5, capacityT: 3.7 },
        { reachM: 9.5, capacityT: 1.8 },
        { reachM: 12.2, capacityT: 1.0 },
        { reachM: 15.3, capacityT: 0.5, flyJib: true },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: ['SWL based on 85% stability & strength', 'Dimensions in metres, 5% tolerance'],
  },
  electrical: '12V negative earth (100 Ah battery)',
  cabin: 'ROPS fully enclosed wide-view',
  cluster: INSTRUMENT_CLUSTER_ITEMS,
  safety: CRANE_SAFETY,
  standardEquipment: CRANE_STANDARD_EQUIPMENT,
  optionalEquipment: [
    'Volvo Eicher 101 HP engine',
    'Tata 49 HP engine',
    '4-part slotted boom (18.9 m height)',
    ...CRANE_OPTIONAL_EQUIPMENT,
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FC-21
// ─────────────────────────────────────────────────────────────────────────────

export const FC21: CraneSpec = {
  kind: 'crane',
  id: 'fc21',
  name: 'FORMA FC-21',
  model: 'FC-21',
  short: 'FC-21',
  type: '20 T crane',
  title: '20-Tonne 4x4 Nextgen Hydraulic Crane',
  tagline: BRAND.craneTagline,
  highlight: 'More lift and reach, with exhaust after-treatment',
  capacityT: 20,
  operatingWeightKg: 19855,
  drive: '4x4 (4-wheel drive)',
  engine: {
    label: 'Volvo Eicher E483 CRDi',
    make: 'Volvo Eicher',
    model: 'E483 CRDi',
    emission: 'CEV Stage IV',
    description:
      '4-cylinder, water-cooled, turbocharged diesel with Electronic Control Unit (ECU) and After Treatment System (ATS) for emission control',
    cylinders: 4,
    cooling: 'Water-cooled',
    afterTreatment: 'standard',
    powerHp: 101,
    ratedRpm: 2200,
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 10,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Auxiliary gearbox with Hi/Low & 2WD/4WD selector',
    clutch: 'Heavy-duty single dry friction hydraulic clutch',
  },
  axles: {
    front: 'Rigidly mounted on chassis',
    rear: 'Drive axle mounted with 2 leaf springs',
  },
  steering: {
    description: 'Full-power orbitrol steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 7.6,
    turningRadiusNote: 'on outer rear wheels',
  },
  brakes: {
    service: 'Dual-circuit fully pneumatic brakes on front & rear wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 38,
    topSpeedNote: 'on even metaled road, without load',
    creepSpeedKmh: 1.3,
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 4300,
    wheelTrackMm: 1840,
    groundClearanceMm: 300,
    overallWidthM: 2.5,
    chartSchematicNote: 'Load chart drawing: 2.5 m width, 4.3 m base',
  },
  tyres: [
    { position: 'Front', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
    { position: 'Rear', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: 'Heavy-duty 5-spool control valve with built-in relief valve',
    filtration: '100-mesh suction strainer & 25-micron return filter',
    cylinders: [
      'Two double-acting lift cylinders',
      'Two double-acting steering cylinders',
      'One double-acting extension cylinder',
    ],
  },
  boom: {
    luffing: { minDeg: -7, maxDeg: 70 },
    variants: [
      {
        id: 'fc21-4part',
        label: '4-part · 20.1 m',
        description:
          '4-part slotted boom — 2 parts hydraulically operated & synchronized + 4th part power-extended',
        sections: 4,
        tipHeightM: 20.1,
        heightNote: 'Tip height 20.1 m to 20.4 m on the 3-part + 1 manual chart',
        loadChartId: 'fc21-4part',
      },
      {
        id: 'fc21-3part',
        label: '3-part · 11.5 m',
        description: 'Optional 3-part slotted boom',
        sections: 3,
        optional: true,
        tipHeightM: 11.5,
        heightNote: 'Tip height 12.1 m in the spec table, 11.5 m on the load chart',
        loadChartId: 'fc21-3part',
      },
    ],
  },
  hoist: {
    winch: '3.5 Tonnes line-pull winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 35,
    linePullT: 3.5,
  },
  loadCharts: [
    {
      id: 'fc21-4part',
      label: '4-part / extended boom',
      boomHeightM: 20.1,
      points: [
        { reachM: 1.5, capacityT: 20 },
        { reachM: 1.7, capacityT: 17 },
        { reachM: 2.3, capacityT: 12.5 },
        { reachM: 3.1, capacityT: 10 },
        { reachM: 4.2, capacityT: 7.0 },
        { reachM: 6.2, capacityT: 4.3 },
        { reachM: 7.2, capacityT: 3.9 },
        { reachM: 10, capacityT: 2.4 },
        { reachM: 12.6, capacityT: 1.5 },
        { reachM: 16.6, capacityT: 0.8 },
      ],
    },
    {
      id: 'fc21-3part',
      label: '3-part boom',
      boomHeightM: 11.5,
      points: [
        { reachM: 1.5, capacityT: 20 },
        { reachM: 1.7, capacityT: 17 },
        { reachM: 2.1, capacityT: 13.5 },
        { reachM: 2.7, capacityT: 10.5 },
        { reachM: 3.0, capacityT: 10 },
        { reachM: 4.2, capacityT: 6.8 },
        { reachM: 4.7, capacityT: 6.0 },
        { reachM: 7.6, capacityT: 3.5 },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: [
      'Rated on firm and level surface',
      'Full rated lifting capacity available in articulated / steered condition',
      'Dimensions in metres, ±5%',
    ],
  },
  electrical: '12V negative earth (100 Ah battery)',
  cabin: 'ROPS fully enclosed wide-view',
  cluster: INSTRUMENT_CLUSTER_ITEMS,
  safety: CRANE_SAFETY,
  standardEquipment: CRANE_STANDARD_EQUIPMENT,
  optionalEquipment: ['3-part slotted boom (12.1 m height)', ...CRANE_OPTIONAL_EQUIPMENT],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FE 250
// ─────────────────────────────────────────────────────────────────────────────

export const FE250: CraneSpec = {
  kind: 'crane',
  id: 'fe250',
  name: 'FORMA FE 250',
  model: 'FE 250',
  short: 'FE 250',
  type: '25 T crane',
  title: '25-Tonne 4x4 Nextgen Pick & Carry Mobile Crane',
  tagline: 'Unleashing Power, Precision & Performance',
  highlight: 'A long boom, with an air-conditioned cabin as an option',
  capacityT: 25,
  operatingWeightKg: 20800,
  drive: '4x4 (4-wheel drive)',
  engine: {
    label: 'Tata 497',
    make: 'Tata',
    model: '497',
    emission: 'BS-III',
    description: '4-cylinder, water-cooled, turbocharged diesel',
    cylinders: 4,
    cooling: 'Water-cooled',
    powerHp: 101,
    powerKw: 74,
    ratedRpm: 2200,
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 12,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Auxiliary gearbox with 2WD/4WD selector for high and low speeds',
    clutch: 'Heavy-duty single dry friction, pneumatic assisted hydraulic clutch',
  },
  axles: {
    front: 'Rigidly mounted on the chassis',
    rear: 'Drive axle mounted with 2 leaf springs',
  },
  steering: {
    description: 'Full-power orbitrol steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 8.2,
    turningRadiusNote: 'on outer rear wheels',
  },
  brakes: {
    service: 'Dual-circuit fully pneumatic brakes on front & rear wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 38,
    topSpeedNote: 'on even metaled road, without load',
    creepSpeedKmh: 1.3,
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 4930,
    wheelTrackMm: 1880,
    groundClearanceMm: 300,
    overallWidthM: 2.5,
    overallHeightM: 3.3,
    chartSchematicNote: 'Load chart drawing: 2.5 m width, 3.3 m height, 4.9 m base',
  },
  tyres: [
    { position: 'Front', size: '12.00 × 24, 20 PR', asWritten: '12.00x24-20 PR', count: 4, rig: { diameterM: 1.225, widthM: 0.315 } },
    { position: 'Rear', size: '12.00 × 24, 20 PR', asWritten: '12.00x24-20 PR', count: 4, rig: { diameterM: 1.225, widthM: 0.315 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: 'Heavy-duty 5-spool control valve with built-in relief valve',
    filtration: '100-mesh suction strainer & 25-micron return filter',
    cylinders: [
      'Two double-acting lift cylinders',
      'Two double-acting steering cylinders',
      'One double-acting extension cylinder',
    ],
  },
  boom: {
    variants: [
      {
        id: 'fe250-4part',
        label: '4-part · 20.2 m',
        description: '4-part slotted boom: 2 parts hydraulically operated & synchronized, 4th part power-extended',
        sections: 4,
        tipHeightM: 20.2,
        heightNote: 'The load chart calls the same boom "3 part + 1 manual"',
        loadChartId: 'fe250-4part',
      },
    ],
  },
  hoist: {
    winch: '4 Tonnes line-pull winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 35,
    linePullT: 4,
  },
  loadCharts: [
    {
      id: 'fe250-4part',
      label: '4-part / extended boom',
      boomHeightM: 20.2,
      points: [
        { reachM: 1.5, capacityT: 25 },
        { reachM: 1.7, capacityT: 21 },
        { reachM: 2.2, capacityT: 17 },
        { reachM: 3.0, capacityT: 13.0 },
        { reachM: 4.2, capacityT: 10.5 },
        { reachM: 6.1, capacityT: 5.7 },
        { reachM: 6.9, capacityT: 4.6 },
        { reachM: 12.1, capacityT: 2.2 },
        { reachM: 16.1, capacityT: 0.9 },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: [
      'SWL based on 85% stability & strength',
      'Rated on firm and level surface',
      'Full rated lifting capacity available in articulated / steered condition',
      'Dimensions in metres, ±5%',
    ],
  },
  electrical: '12V negative earth (110 Ah battery)',
  cabin: 'Bigger front windscreen, air conditioning as an option',
  cluster: [
    'Fuel level',
    'Low fuel',
    'Engine oil pressure',
    'Air pressure',
    'Low air pressure',
    'Parking brake',
    'Coolant temperature',
    'Engine RPM',
    'Engine hour recorder',
    'Speedometer',
    'Odometer',
    'Neutral position safe start',
    '2WD / 4WD drive',
  ],
  safety: CRANE_SAFETY,
  standardEquipment: ['Front work lights', 'Reflectors & rear-view mirror', 'Tool kit', 'Cabin fan', 'Wiper motor', 'Digital cluster', 'Front outriggers', 'Rotating beacon light'],
  optionalEquipment: [
    'Air-conditioned (AC) cabin',
    'Safe Load Indicator (SLI)',
    'Fly jib (1.25 T max)',
    'Over-hoist hydraulic cutoff',
    'Fire extinguisher',
    'Cabin front glass protector',
    'Helper / slinger seat',
    'Drag winch',
    'Front & side proximity sensors',
    'Man basket attachment',
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FE 150
// ─────────────────────────────────────────────────────────────────────────────

const FE_TAGLINE = 'Unleashing Power, Precision & Performance';
const FE_CYLINDERS = ['Two double-acting lift cylinders', 'Two double-acting steering cylinders', 'One double-acting extension cylinder'];
/** Instruments that the FE 150, FE 210 and FE 300 leaflets list alike. */
const FE_GAUGES = ['Water temperature', 'Engine oil pressure', 'Fuel', 'Engine RPM with hour recorder', 'Air pressure', 'Speedometer'] as const;

export const FE150: CraneSpec = {
  kind: 'crane',
  id: 'fe150',
  name: 'FORMA FE 150',
  model: 'FE 150',
  short: 'FE 150',
  type: '15 T crane',
  title: '15-Tonne 4x4 Nextgen Pick & Carry Mobile Crane',
  tagline: FE_TAGLINE,
  highlight: 'The lightest, with the most ground clearance',
  capacityT: 15,
  operatingWeightKg: 15220,
  drive: '4x4 (all-wheel drive)',
  engine: {
    label: 'Tata 497',
    make: 'Tata',
    model: '497',
    emission: 'BS-III',
    description: '4-cylinder, water-cooled diesel',
    cylinders: 4,
    cooling: 'Water-cooled',
    powerHp: 101,
    note: 'One line of the leaflet rates the engine at 55 HP (41 kW) at 2000 RPM. Ask us which version is delivered.',
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty Tata synchromesh',
    forwardSpeeds: 10,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Hi/Low drive selector for creep speed',
    clutch: 'Heavy-duty hydraulic clutch',
  },
  axles: {
    front: 'Rigidly welded on the chassis',
    rear: 'Drive axle mounted with leaf springs',
  },
  steering: {
    description: 'Full-power orbitrol steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 7,
    turningRadiusNote: 'approx.',
  },
  brakes: {
    service: 'Dual-circuit brakes, fully air actuated on the rear wheels and pneumatically assisted hydraulic on the front wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 35,
    topSpeedNote: 'on even metaled road, without load',
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 4150,
    wheelTrackMm: [1900, 1800],
    groundClearanceMm: 350,
    overallWidthM: 2.4,
    chartSchematicNote: 'Load chart drawing: 2.4 m front and 1.9 m rear width, 4.15 m base, 1.53 m rear overhang',
  },
  tyres: [
    { position: 'Front', size: '11.00 × 20', asWritten: '11.00 x 20', count: 4, rig: { diameterM: 1.07, widthM: 0.28 } },
    { position: 'Rear', size: '14.00 × 25', asWritten: '14.00 x 25', count: 2, rig: { diameterM: 1.34, widthM: 0.375 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: '3-spool control valve with built-in relief valve',
    filtration: '100-mesh suction strainer & 25-micron return filter',
    cylinders: FE_CYLINDERS,
  },
  boom: {
    luffing: { minDeg: -3, maxDeg: 75 },
    variants: [
      {
        id: 'fe150-3part',
        label: '3-part · 11.2 m',
        description: '3-part slotted boom with hydraulically operated, synchronized extensions',
        sections: 3,
        tipHeightM: 11.2,
        tipAtDeg: 70,
        loadChartId: 'fe150-3part',
      },
      {
        id: 'fe150-4part',
        label: '4-part · 16.3 m',
        description: 'Optional 4-part slotted boom, 4th part power-extended',
        sections: 4,
        optional: true,
        tipHeightM: 16.3,
        loadChartId: 'fe150-4part',
      },
      {
        id: 'fe150-189',
        label: '4-part · 18.9 m',
        description: 'Optional 4-part slotted boom',
        sections: 4,
        optional: true,
        tipHeightM: 18.9,
        heightNote: 'The leaflet prints no separate load chart for this boom',
        loadChartId: 'fe150-4part',
      },
    ],
  },
  hoist: {
    winch: 'Winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '4 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 50,
  },
  loadCharts: [
    {
      id: 'fe150-3part',
      label: '3-part boom',
      boomHeightM: 11.2,
      points: [
        { reachM: 1.5, capacityT: 15 },
        { reachM: 1.7, capacityT: 13 },
        { reachM: 2.4, capacityT: 10.6 },
        { reachM: 3.0, capacityT: 7.8 },
        { reachM: 3.9, capacityT: 5.6 },
        { reachM: 5.5, capacityT: 4.0 },
        { reachM: 8.2, capacityT: 2.7 },
      ],
    },
    {
      id: 'fe150-4part',
      label: '4-part boom, 4th part power-extended',
      boomHeightM: 16.3,
      points: [
        { reachM: 1.5, capacityT: 15 },
        { reachM: 1.7, capacityT: 13 },
        { reachM: 2.2, capacityT: 10.8 },
        { reachM: 3.6, capacityT: 6.5 },
        { reachM: 4.9, capacityT: 4.6 },
        { reachM: 6.4, capacityT: 3.4 },
        { reachM: 10.5, capacityT: 1.6 },
        { reachM: 13.1, capacityT: 0.8 },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: [
      'The specification is for the crane with the 11.2 m boom',
      'Rated on firm and level surface',
      'Full rated lifting capacity available in articulated / steered condition',
      'Dimensions in metres, 5% tolerance',
    ],
  },
  electrical: '12V negative earth, 35 A alternator, 110 Ah battery',
  cabin: 'Front-mounted, fully enclosed wide-view cabin',
  cluster: FE_GAUGES,
  safety: CRANE_SAFETY,
  standardEquipment: ['Front-mounted fully enclosed wide-view cabin', 'Rear-view camera', 'Front work lights', 'Rotating beacon light', 'Reflectors & rear-view mirrors', 'Tool kit', 'Cabin fan', 'Instrument cluster'],
  optionalEquipment: [
    '4-part slotted boom (16.3 m height)',
    '4-part slotted boom (18.9 m height)',
    'Fly jib (2.7 m, 1.25 T)',
    'Front outriggers',
    'Safe Load Indicator / LMI',
    'Over-hoist hydraulic cutoff',
    'Fire extinguisher',
    'Spark arrestor',
    'Front & side proximity sensors',
    'Cabin front glass protector',
    'Helper / slinger seat',
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FE 210
// ─────────────────────────────────────────────────────────────────────────────

export const FE210: CraneSpec = {
  kind: 'crane',
  id: 'fe210',
  name: 'FORMA FE 210',
  model: 'FE 210',
  short: 'FE 210',
  type: '20 T crane',
  title: '20-Tonne 4x4 Nextgen Pick & Carry Mobile Crane',
  tagline: FE_TAGLINE,
  highlight: 'A 20-tonne crane with a Tata engine and gauges',
  capacityT: 20,
  operatingWeightKg: 19855,
  drive: '4x4 (2/4 wheel drive)',
  engine: {
    label: 'Tata',
    make: 'Tata',
    model: '',
    emission: 'BS-III',
    description: '4-cylinder, water-cooled diesel',
    cylinders: 4,
    cooling: 'Water-cooled',
    powerHp: 101,
    ratedRpm: 2200,
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 8,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Hi/Low drive selector for creep speed',
    clutch: 'Heavy-duty single dry friction hydraulic clutch',
  },
  axles: {
    front: 'Rigidly mounted on the chassis',
    rear: 'Drive axle mounted with 2 leaf springs',
  },
  steering: {
    description: 'Full-power orbital steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 7.6,
    turningRadiusNote: 'on outer rear wheels',
  },
  brakes: {
    service: 'Dual-circuit fully pneumatic brakes on front & rear wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 35,
    topSpeedNote: 'on even metaled road, without load',
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 4300,
    wheelTrackMm: 1840,
    groundClearanceMm: 300,
    overallWidthM: 2.5,
    chartSchematicNote: 'Load chart drawing: 2.5 m width, 4.3 m base, 1.5 m rear overhang',
  },
  tyres: [
    { position: 'Front', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
    { position: 'Rear', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: 'Heavy-duty 5-spool control valve with built-in relief valve',
    filtration: '100-mesh suction strainer & 25-micron full-flow return filter',
    cylinders: FE_CYLINDERS,
  },
  boom: {
    luffing: { minDeg: -10, maxDeg: 65 },
    variants: [
      {
        id: 'fe210-4part',
        label: '4-part · 19.7 m',
        description: '4-part slotted boom: 2 parts hydraulically operated & synchronized, 4th part power-extended',
        sections: 4,
        tipHeightM: 19.7,
        sheaveHeightM: 19.4,
        heightNote: 'The load chart calls the same boom "3 part + 1 manual"',
        loadChartId: 'fe210-4part',
      },
      {
        id: 'fe210-3part',
        label: '3-part · 12.1 m',
        description: 'Optional 3-part slotted boom',
        sections: 3,
        optional: true,
        tipHeightM: 12.1,
        sheaveHeightM: 11.8,
        loadChartId: 'fe210-3part',
      },
    ],
  },
  hoist: {
    winch: '3.5 Tonnes line-pull winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 35,
    linePullT: 3.5,
  },
  loadCharts: [
    {
      id: 'fe210-4part',
      label: '3-part boom + 1 manual',
      boomHeightM: 19.7,
      points: [
        { reachM: 1.5, capacityT: 20 },
        { reachM: 1.7, capacityT: 17 },
        { reachM: 2.3, capacityT: 12.5 },
        { reachM: 3.1, capacityT: 10 },
        { reachM: 4.1, capacityT: 7.0 },
        { reachM: 6.2, capacityT: 4.3 },
        { reachM: 7.2, capacityT: 3.9 },
        { reachM: 10, capacityT: 2.4 },
        { reachM: 12.5, capacityT: 1.5 },
        { reachM: 16.5, capacityT: 0.8 },
      ],
    },
    {
      // The chart prints 11.0 m / 1.0 T beyond the drawn boom, which ends at 8.2 m: the fly jib.
      id: 'fe210-3part',
      label: '3-part boom',
      boomHeightM: 12.1,
      points: [
        { reachM: 1.5, capacityT: 20 },
        { reachM: 1.7, capacityT: 17 },
        { reachM: 2.3, capacityT: 12.5 },
        { reachM: 3.3, capacityT: 9.5 },
        { reachM: 4.1, capacityT: 7.0 },
        { reachM: 5.4, capacityT: 5.0 },
        { reachM: 8.2, capacityT: 3.4 },
        { reachM: 11, capacityT: 1.0, flyJib: true },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: ['Rated on firm and level surface', 'Full rated lifting capacity available in articulated / steered condition', 'Dimensions in metres, ±5%'],
  },
  electrical: '24V negative earth',
  cabin: 'ROPS fully enclosed wide-view',
  cluster: FE_GAUGES,
  safety: CRANE_SAFETY,
  standardEquipment: ['Front outriggers', 'ROPS fully enclosed wide-view cabin', 'Rear-view camera', 'Front & rear work lights', 'Reflectors & rear-view mirrors', 'Tool kit', 'Cabin fan', 'Wiper motor', 'Rotating beacon light', 'Gauges'],
  optionalEquipment: [
    '3-part slotted boom (12.1 m height)',
    'Fly jib (1.25 T max)',
    'Safe Load Indicator / LMI',
    'Over-hoist hydraulic cutoff',
    'Fire extinguisher',
    'Spark arrestor',
    'Drag winch',
    'Front & side proximity sensors',
    'Cabin front glass protector',
    'Helper / slinger seat',
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FEX 360
// ─────────────────────────────────────────────────────────────────────────────

export const FEX360: CraneSpec = {
  kind: 'crane',
  id: 'fex360',
  name: 'FORMA FEX 360',
  model: 'FEX 360',
  short: 'FEX 360',
  type: '20 T crane, 360°',
  title: '20-Tonne 4x4 Nextgen 360° Multi-Activity Crane',
  tagline: 'Combination of Power, Precision & Performance',
  highlight: 'Turns its boom all the way round on outriggers',
  capacityT: 20,
  operatingWeightKg: 20400,
  drive: '4x4 (4-wheel drive)',
  engine: {
    label: 'Ashok Leyland 497TC60',
    make: 'Ashok Leyland',
    model: '497TC60',
    emission: 'BS-III',
    description: '4-cylinder, water-cooled, turbocharged diesel',
    cylinders: 4,
    cooling: 'Water-cooled',
    powerHp: 101,
    ratedRpm: 2200,
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 8,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Hi/Low drive selector for creep speed',
    clutch: 'Heavy-duty single dry friction hydraulic clutch',
  },
  axles: {
    front: 'Drive axle rigidly mounted on the chassis',
    rear: 'Drive axle mounted with 2 leaf springs',
  },
  steering: {
    description: 'Full-power orbitrol steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 7.6,
    turningRadiusNote: 'on outer rear wheels',
  },
  brakes: {
    service: 'Dual-circuit fully pneumatic brakes on front & rear wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 38,
    topSpeedNote: 'on even metaled road, without load',
    gradeabilityPct: 40,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 4500,
    overallWidthM: 2.95,
    chartSchematicNote: 'Load chart drawing: 2.95 m width, 4.5 m base, 1.5 m rear overhang, 6.84 m chassis length',
  },
  tyres: [
    { position: 'Front', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
    { position: 'Rear', size: '12.00 × 20, 18 PR', asWritten: '12.00x20-18 PR', count: 4, rig: { diameterM: 1.12, widthM: 0.305 } },
  ],
  hydraulics: {
    pump: 'Gear type tandem pump',
    controlValve: '4 spools for crane operation, 7 spools for the outriggers',
    filtration: '100-mesh suction strainer & 25-micron full-flow return filter',
    cylinders: [
      'Two double-acting derricking cylinders with counter balance safety valve',
      'One double-acting telescoping cylinder with counter balance safety valve',
      'Twin double-acting steering cylinders',
      'Outrigger jacks with safety lock valve',
    ],
  },
  boom: {
    luffing: { minDeg: -2, maxDeg: 64 },
    variants: [
      {
        id: 'fex360-carry',
        label: 'Pick & carry',
        description: '4-section boom: 2 sections hydraulically operated & synchronized, 4th section power-extended',
        sections: 4,
        tipHeightM: 19.2,
        heightNote: 'With the fly jib the chart goes up to 21.6 m',
        loadChartId: 'fex360-carry',
      },
      {
        id: 'fex360-slew',
        label: 'Slewing on outriggers',
        description: 'Four outriggers out and down, then the boom turns all the way round',
        sections: 4,
        tipHeightM: 19.2,
        loadChartId: 'fex360-carry',
        slews: true,
      },
    ],
  },
  slewing: {
    range: '360° continuous',
    superstructure: 'Slews continuously in either direction on a sealed slew bearing',
    drive: 'Hydraulic motor with counter balance valve',
    outriggers: {
      front: 'Telescopic beams with vertical hydraulic jacks and safety lock valve',
      rear: 'Swing and telescopic beams with vertical hydraulic jacks and safety lock valve',
    },
    baseM: { width: 4, front: 2.05, rear: 2.6 },
    table: {
      id: 'fex360-slew',
      label: 'Slew duty, 360° on outriggers',
      from: 'slewing centre',
      lengthsM: [6.5, 8.5, 10.5, 12.5, 14.5, 17.1, 19.9],
      heads: [undefined, undefined, undefined, undefined, undefined, 'Manual ext.', 'Fly jib'],
      rows: [
        [2.5, 18, 9],
        [2.8, 16, 9],
        [3, 14, 9],
        [4, 10.5, 9, 9],
        [5, 7.5, 7.25, 7.1, 7],
        [6, null, 5.8, 5.6, 5.4, 5.3],
        [7, null, 4.1, 4.1, 4, 4, 2],
        [8, null, null, 3.8, 3.8, 3.6, 1.8, 1.25],
        [9, null, null, 2.7, 2.7, 2.6, 1.6, 1.2],
        [10, null, null, null, 2, 2, 1.2, 1],
        [11, null, null, null, 1.8, 1.8, 1.1, 0.9],
        [12, null, null, null, null, 1.4, 1.1, 0.8],
        [13, null, null, null, null, 1.2, 1, 0.7],
        [14, null, null, null, null, null, 1, 0.7],
        [15, null, null, null, null, null, 0.8, 0.6],
        [16, null, null, null, null, null, 0.7, 0.6],
        [17, null, null, null, null, null, 0.6, 0.5],
      ],
      notes: ['Outriggers fully swung out and fully extended', 'Only on firm level ground', 'SWL based on 85% stability as per IS: 4573', 'Lifting capacity = actual load + chain / slings'],
    },
  },
  hoist: {
    winch: 'Winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 40,
  },
  loadCharts: [
    {
      id: 'fex360-carry',
      label: 'Pick & carry duty',
      boomHeightM: 19.2,
      points: [
        { reachM: 1.5, capacityT: 20 },
        { reachM: 1.7, capacityT: 17 },
        { reachM: 2.8, capacityT: 10.2 },
        { reachM: 4.0, capacityT: 6.7 },
        { reachM: 6.0, capacityT: 4.0 },
        { reachM: 8.0, capacityT: 3.0 },
        { reachM: 10, capacityT: 2.4 },
        { reachM: 11.9, capacityT: 1.6 },
        { reachM: 15.8, capacityT: 0.8 },
        { reachM: 18.3, capacityT: 0.5, flyJib: true },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    manualExtensionMaxT: 2.0,
    notes: ['Reach is measured from the front axle', 'Dimensions in metres, ±5%'],
  },
  electrical: '12V negative earth',
  cabin: 'ROPS fully enclosed wide-view',
  cluster: ['Fuel level', 'Air pressure', 'Oil pressure', 'Coolant temp', 'Engine RPM', 'Speedometer', 'Odometer', 'Engine hour recorder'],
  safety: ['Safe load indicator with cutoff', 'Hose failure protection', 'Audio over-hoisting indication with cutoff', 'Safety brakes on hoist', 'Self-adjusting hook block', 'Rear wheel guards'],
  standardEquipment: ['ROPS fully enclosed wide-view cabin', 'Front work lights', 'Reflectors & rear-view mirror', 'Tool kit', 'Cabin fan', 'Wiper motor', 'Instrument cluster', 'Rear-view camera', 'Front outriggers', 'Rotating beacon light'],
  optionalEquipment: ['Fly jib (1.25 T max)', 'Spark arrestor', 'Fire extinguisher', 'Front & side proximity sensors', 'Cabin front glass protector'],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FE 300
// ─────────────────────────────────────────────────────────────────────────────

export const FE300: CraneSpec = {
  kind: 'crane',
  id: 'fe300',
  name: 'FORMA FE 300',
  model: 'FE 300',
  short: 'FE 300',
  type: '30 T crane',
  title: '30-Tonne 4x4 Nextgen Pick & Carry Mobile Crane',
  tagline: FE_TAGLINE,
  highlight: 'The strongest pick & carry crane, with a BS-V engine',
  capacityT: 30,
  operatingWeightKg: 20250,
  drive: '4x4 (all-wheel drive)',
  engine: {
    label: 'Ashok Leyland H4C413022',
    make: 'Ashok Leyland',
    model: 'H4C413022',
    emission: 'CEV BS-V',
    description: '4-cylinder, water-cooled diesel with Electronic Control Unit (ECU)',
    cylinders: 4,
    cooling: 'Water-cooled',
    powerHp: 130,
    powerKw: 95.6,
    ratedRpm: 2200,
  },
  optionalEngines: [],
  transmission: {
    description: 'Heavy-duty synchromesh',
    forwardSpeeds: 12,
    reverseSpeeds: 2,
    auxiliaryGearbox: 'Hi/Low drive selector for creep speed',
    clutch: 'Heavy-duty hydraulic clutch',
  },
  axles: {
    front: 'Rigidly mounted on the chassis',
    rear: 'Drive axle mounted with 2 heavy-duty leaf springs',
  },
  steering: {
    description: 'Full-power orbitrol steering with twin hydraulic double-acting cylinders',
    articulationDeg: 40,
    turningRadiusM: 8.2,
    turningRadiusNote: 'approx.',
  },
  brakes: {
    service: 'Dual-circuit fully pneumatic brakes on front & rear wheels',
    parking: 'Pneumatically operated fail-safe parking brake',
  },
  performance: {
    topSpeedKmh: 36,
    topSpeedNote: 'on even metalled road, without load',
    gradeabilityPct: 36,
    gradeabilityNote: 'unladen',
  },
  dimensions: {
    wheelbaseMm: 5100,
    wheelTrackMm: [1900, 1770],
    groundClearanceMm: 300,
    overallWidthM: 2.6,
    chartSchematicNote: 'Load chart drawing: 2.6 m width, 5.1 m base, 1.55 m rear overhang',
  },
  tyres: [
    { position: 'Front', size: '12.00 × 24, 20 PR', asWritten: '12.00 x 24 - 20 PR', count: 4, rig: { diameterM: 1.225, widthM: 0.315 } },
    { position: 'Rear', size: '17.50 × 25, 20 PR', asWritten: '17.50 x 25 - 20 PR', count: 2, rig: { diameterM: 1.35, widthM: 0.445 } },
  ],
  hydraulics: {
    pump: 'Gear / intra-vane type main pump',
    controlValve: 'Heavy-duty 5-spool control valve with built-in relief valve',
    filtration: '100-mesh suction strainer & 25-micron full-flow return filter',
    cylinders: [...FE_CYLINDERS, 'Two double-acting outrigger cylinders'],
  },
  boom: {
    luffing: { minDeg: -3, maxDeg: 66 },
    variants: [
      {
        id: 'fe300-3part',
        label: '3-part · 11.4 m',
        description: '3-part slotted boom with hydraulically operated, synchronized extensions',
        sections: 3,
        tipHeightM: 11.4,
        tipAtDeg: 60,
        loadChartId: 'fe300-3part',
      },
      {
        id: 'fe300-4part',
        label: '4-part · 18.1 m',
        description: 'Optional 4-part slotted boom',
        sections: 4,
        optional: true,
        tipHeightM: 18.1,
        sheaveHeightM: 17.7,
        tipAtDeg: 60,
        loadChartId: 'fe300-4part',
      },
    ],
  },
  hoist: {
    winch: 'Winch driven by hydraulic motor with rope tensioner',
    hookBlock: 'Self-adjusting hook block',
    ropeFalls: '6 falls',
    ropeDiaMm: 13,
    lineSpeedMpm: 35,
  },
  loadCharts: [
    {
      id: 'fe300-3part',
      label: '3-part boom',
      boomHeightM: 11.4,
      points: [
        { reachM: 1.4, capacityT: 30 },
        { reachM: 1.5, capacityT: 28 },
        { reachM: 1.7, capacityT: 26 },
        { reachM: 2.7, capacityT: 14.5 },
        { reachM: 3.3, capacityT: 11.4 },
        { reachM: 4.3, capacityT: 9.0 },
        { reachM: 5.3, capacityT: 6.6 },
        { reachM: 8.4, capacityT: 4.3 },
      ],
    },
    {
      id: 'fe300-4part',
      label: '4-part boom',
      boomHeightM: 18.1,
      points: [
        { reachM: 1.4, capacityT: 30 },
        { reachM: 1.5, capacityT: 28 },
        { reachM: 1.7, capacityT: 26 },
        { reachM: 2.7, capacityT: 14.5 },
        { reachM: 3.3, capacityT: 11.4 },
        { reachM: 4.7, capacityT: 8.0 },
        { reachM: 6.4, capacityT: 5.5 },
        { reachM: 7.1, capacityT: 5.0 },
        { reachM: 8.4, capacityT: 3.4 },
        { reachM: 12.2, capacityT: 2.25 },
        { reachM: 15.9, capacityT: 1.2 },
      ],
    },
  ],
  chartLimits: {
    flyJibMaxT: 1.25,
    notes: ['Lifting capacity free on wheels', 'Dimensions in metres, ±5%'],
  },
  electrical: '12V negative earth (130 Ah battery)',
  cabin: 'Front-mounted, fully enclosed wide-view cabin',
  cluster: FE_GAUGES,
  safety: CRANE_SAFETY,
  standardEquipment: ['Front outriggers', 'Front-mounted fully enclosed wide-view cabin', 'Rear-view camera', 'Front & rear work lights', 'Reflectors & rear-view mirrors', 'Tool kit', 'Cabin fan', 'Rotating beacon light', 'Wiper motor', 'Gauges'],
  optionalEquipment: [
    '4-part slotted boom (18.1 m height)',
    'Fly jib (1.25 T max)',
    'Safe Load Indicator / LMI',
    'Over-hoist hydraulic cutoff',
    'Fire extinguisher',
    'Drag winch',
    'Front & side proximity sensors',
    'Cabin front glass protector',
    'Helper / slinger seat',
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FETC 800
// ─────────────────────────────────────────────────────────────────────────────

const FETC_LENGTHS = [11.6, 15.65, 19.7, 25.78, 31.85, 37.93, 44] as const;

export const FETC: TruckCraneSpec = {
  kind: 'truck',
  id: 'fetc',
  name: 'FORMA FETC 800',
  model: 'FETC 800',
  short: 'FETC 800',
  type: 'Truck mounted crane',
  title: '80-Tonne 8x4 Truck Mounted Crane',
  tagline: FE_TAGLINE,
  capacityT: 80,
  operatingWeightKg: 48047,
  axleLoadsKg: { front1: 9893, front2: 9917, rear: 28237 },
  drive: '8x4x4 (4 wheel drive & 4 wheel steer)',
  chassis: 'Torsion-proof chassis of high tensile steel plates with built-in outrigger boxes',
  driverCab: 'Full-width cabin with seats for driver and co-driver',
  engine: {
    label: 'Mahindra Power or suitable',
    make: 'Mahindra Power or suitable',
    model: '',
    emission: 'BS-V',
    description: 'Turbocharged, intercooled diesel',
    cooling: 'Intercooled',
    powerHp: 274,
    ratedRpm: 2200,
    note: 'Drawn with four cylinders: the leaflet does not give their number.',
  },
  transmission: {
    description: 'Synchromesh gearbox with crawler gear',
    forwardSpeeds: 9,
    reverseSpeeds: 1,
    clutch: 'Single dry plate (395 mm), hydraulically actuated diaphragm type',
  },
  brakes: {
    service: 'Air-pressurized, diaphragm operated service brake on all wheels, dual line',
    parking: 'Pneumatic hand brake with flick valve on the rear wheels',
  },
  topSpeedKmh: 49,
  tyres: [{ position: 'All wheels', size: '12.00 × 24, 16 PR', asWritten: '12.00 X 24-16 ply rating', count: 12, rig: { diameterM: 1.225, widthM: 0.315 } }],
  spareTyres: 1,
  outriggers: {
    description: 'Four hydraulic beams with vertical jacks and lock valves; the shoes come off and stow away',
    fifth: 'Fifth outrigger jack below the cabin',
    baseM: { width: 7.6, length: 6.1 },
    seconds: { out: 34, in: 26, down: 30, up: 38 },
  },
  hydraulics: {
    pump: 'High-pressure triple pump, driven by the transmission PTO, for all circuits but the steering',
    valves: 'Pilot operated check valves in all load lifting and jack cylinders, pressure relief in the main circuit',
    derricking: 'Double-acting cylinder with counter balance safety valve',
    telescoping: 'Twin double-acting cylinders, each with a counter balance valve',
  },
  slewing: {
    range: '360°, unlimited in either direction',
    ring: 'Sealed slew ring with internal teeth',
    drive: 'Piston type motor, reduction gear and pinion, double counter balance valve',
    rpm: [0, 2],
  },
  boom: {
    description: 'Five U-section boom of high tensile plates',
    sections: 5,
    lengthsM: FETC_LENGTHS,
    luffing: { minDeg: -2, maxDeg: 80 },
    derrickingS: [50, 80],
    telescopingS: 150,
  },
  hoist: {
    winch: 'Piston type hydraulic motor, grooved barrel and reduction gear, with counter balance valve',
    hookBlock: 'Hook block with 6 sheaves',
    ropeDiaMm: 20,
    lineSpeedMpm: 90,
  },
  table: {
    id: 'fetc-360',
    label: 'Rated capacity, 360° on outriggers',
    from: 'slewing centre',
    lengthsM: FETC_LENGTHS,
    rows: [
      [3, 80, 54.1, 43.05],
      [3.5, 70, 53, 43.05, 28.5],
      [4, 61.8, 51, 42, 28.5],
      [4.5, 55.1, 47, 40.5, 28.5, 19],
      [5, 51, 44.4, 38.3, 27.4, 19],
      [5.5, 45.7, 41, 36, 26.5, 18.5],
      [6, 41.7, 38.5, 34, 25.4, 18.5, 15],
      [6.5, 38.2, 34.8, 31.5, 24.5, 18.5, 14.5],
      [7, 33, 30.1, 28.7, 23.5, 18, 14.5, 10],
      [7.5, 28.2, 26, 25.4, 22.5, 18, 14, 10],
      [8, 25, 23.5, 22.5, 21.5, 17.5, 14, 9.8],
      [9, 20.2, 19.1, 19, 19, 16.5, 13.5, 9.8],
      [10, null, 16, 15.5, 15.5, 15, 13, 9.5],
      [11, null, 14, 13, 13, 13.5, 12, 9.5],
      [12, null, 11, 11, 11, 12, 11, 9],
      [14, null, null, 8.05, 8.5, 9, 9.5, 8],
      [16, null, null, 5.9, 6.2, 7, 7.4, 7],
      [18, null, null, null, 5, 5.8, 5.5, 5.9],
      [20, null, null, null, 3.6, 4.5, 4.5, 4.6],
      [22, null, null, null, null, 3.5, 3.5, 3.8],
      [24, null, null, null, null, 2.5, 2.5, 3],
      [26, null, null, null, null, 2, 2, 2.3],
      [28, null, null, null, null, null, 1.5, 1.8],
      [30, null, null, null, null, null, 1.2, 1.6],
      [32, null, null, null, null, null, null, 1.2],
    ],
    notes: ['In accordance with IS: 4573-1982, at most 85% of the tipping load', 'Gross loads: hook block, slings and tackle count as part of the load', 'Outriggers fully extended and jacked on a firm, rigid and level surface'],
  },
  jib: {
    lengthsM: [9.6, 16.1],
    offsetsDeg: [0, 15, 30],
    rows: [
      [80, 3800, 2700, 2400, 2500, 1400, 1100],
      [75, 3600, 2500, 2300, 2100, 1250, 1040],
      [72, 3200, 2300, 2200, 1800, 1150, 990],
      [70, 2900, 2200, 1900, 1700, 1100, 950],
      [65, 2400, 2000, 1900, 1400, 950, 880],
      [60, 1850, 1800, 1600, 1200, 900, 830],
      [55, 1250, 1200, 1100, 900, 800, 750],
      [50, 750, 700, 650, 800, 550, 500],
    ],
  },
  dimensions: {
    lengthMm: 14430,
    chassisLengthMm: 11920,
    widthMm: 2950,
    heightMm: 3965,
    deckHeightMm: 1790,
    axlesMm: [2800, 1400, 4250, 1360, 2110],
    trackFrontMm: 2083,
    trackRearMm: 1950,
    tailRadiusMm: 4180,
    approachDeg: 15,
    departureDeg: 13,
  },
  refill: { hydraulicTankL: 850, fuelTankL: 335 },
  operatorCabin: 'Cabin with panoramic view, joystick controls for the crane motions, fan and lights',
  safety: [
    'Safe load indicator for radius and hook load, with a visual sign near the limit and an audible one beyond it',
    'Overload and over-hoist cutoff',
    'Pressure relief in the main circuit',
    'Pilot operated check valves in all load lifting and jack cylinders',
  ],
  optionalEquipment: ['Side-folding lattice jib, 9 to 16.0 m, with three offset positions'],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FBL 96 / FBL 100
// ─────────────────────────────────────────────────────────────────────────────

const DIPPER_STANDARD: DipperFigures = {
  maxDigDepthM: 4.25,
  reachGroundToRearWheelCentreM: 6.73,
  reachGroundToSlewCentreM: 5.5,
  reachFullHeightToSlewCentreM: 2.78,
  maxWorkingHeightM: 5.47,
  maxLoadOverHeightM: 3.79,
  bucketRotationDeg: 175,
  sideReachToCentreLineM: 5.59,
};

const DIPPER_RETRACTED: DipperFigures = {
  maxDigDepthM: 4.0,
  reachGroundToRearWheelCentreM: 6.74,
  reachGroundToSlewCentreM: 5.4,
  reachFullHeightToSlewCentreM: 2.88,
  maxWorkingHeightM: 5.48,
  maxLoadOverHeightM: 3.82,
  bucketRotationDeg: 185,
  sideReachToCentreLineM: 5.81,
};

const DIPPER_EXTENDED: DipperFigures = {
  maxDigDepthM: 5.0,
  reachGroundToRearWheelCentreM: 7.74,
  reachGroundToSlewCentreM: 6.5,
  reachFullHeightToSlewCentreM: 3.8,
  maxWorkingHeightM: 6.3,
  maxLoadOverHeightM: 4.64,
  bucketRotationDeg: 185,
  sideReachToCentreLineM: 6.81,
};

export const FBL: BackhoeSpec = {
  kind: 'backhoe',
  id: 'fbl',
  name: 'FORMA FBL 96 / FBL 100',
  model: 'FBL 96 / 100',
  short: 'FBL',
  type: 'Backhoe loader',
  title: '4x4 Backhoe Loader',
  tagline: BRAND.backhoeTagline,
  operatingWeightKg: 8040,
  maxSpeedKmh: 40,
  drive: '4x4 (4WD)',
  engines: [
    {
      variant: 'FBL 100',
      label: 'Perkins 1104D-44TA',
      make: 'Perkins',
      model: '1104D-44TA',
      emission: 'EU Stage IIIA / U.S. EPA Tier 3 equivalent',
      description: '4-cylinder, turbocharged, water-cooled diesel',
      cylinders: 4,
      cooling: 'Water-cooled',
      powerHp: 100,
      powerKw: 74.5,
      ratedRpm: 2200,
      maxTorqueNm: 418,
      maxTorqueRpm: 1400,
    },
    {
      variant: 'FBL 96',
      label: 'Kirloskar 4R1040TA',
      make: 'Kirloskar',
      model: '4R1040TA',
      emission: 'BS III',
      description: '4-cylinder, turbocharged, water-cooled diesel',
      cylinders: 4,
      cooling: 'Water-cooled',
      powerHp: 96,
      ratedRpm: 2200,
      maxTorqueNm: 377,
      maxTorqueRpm: 1400,
    },
  ],
  transmission: {
    description:
      'Synchro shuttle transmission with torque converter & synchronised gearbox (Carraro transmission)',
    shuttle: 'Single-switch forward-reverse function',
    forwardSpeeds: 4,
    reverseSpeeds: 4,
  },
  axles: {
    front: 'Centrally pivoted 4WD drive & steer axle',
    rear: 'Rigid axle with Carraro planetary drive',
  },
  steering: {
    description: 'Hydrostatic steering',
    turningRadiusWithoutBrakeM: 4.4,
    turningRadiusWithBrakeM: 3.5,
  },
  brakes: {
    service: 'Hydraulically actuated wet disc brakes at rear wheels, twin pedals in cabin',
    parking: 'Mechanically actuated parking disc brake',
  },
  hydraulics: {
    mainPumpFlowLpm: [118, 145],
    reliefPressureBar: 225,
  },
  electrical: '12V battery with negative earth and suitable alternator',
  refill: {
    hydraulicTankL: 90,
    fuelTankL: 150,
    engineOilL: 11.5,
    transmissionAndTorqueConverterL: 17,
    rearAxlePlanetaryL: 3,
    differentialHousingL: 14.5,
  },
  tyres: [
    { position: 'Front (4WD)', size: '12.5/80 × 18, 12 PR', asWritten: '12.5 / 80 – 18-12 PR', count: 2, rig: { diameterM: 0.97, widthM: 0.32 } },
    { position: 'Rear (standard)', size: '16.9 × 28, 12 PR', asWritten: '16.90 - 28 – 12 PR', count: 2, rig: { diameterM: 1.44, widthM: 0.43 } },
  ],
  optionalTyres: {
    position: 'Optional heavy-duty',
    size: '14.00 × 25',
    asWritten: '14.00 x 25',
    rig: { diameterM: 1.3, widthM: 0.36 },
  },
  dimensions: {
    overallLengthM: 6.2,
    overallHeightM: 3.6,
    cabHeightM: 2.9,
    wheelbaseM: 2.18,
    groundClearanceM: 0.35,
    slewGroundClearanceM: 0.66,
    widthOverBucketM: 2.5,
    rearWidthMm: 2270,
    trackFrontM: 1.84,
    trackRearM: 1.55,
  },
  loader: {
    bucketCapacityM3: 1.1,
    payloadKg: 1900,
    breakoutForceKgf: 4950,
    dumpHeightAt40DegM: 2.76,
    loadOverHeightM: 3.34,
    bucketPinHeightM: 3.63,
    reachAtGroundM: 1.77,
    reachAtFullHeightDumpedM: 0.89,
    digDepthBelowGroundM: 0.08,
    maxReachAtFullHeightM: 1.22,
    rollbackAtGroundDeg: 44,
    dumpAngleDeg: 45,
    fullOperatingHeightM: 4.13,
  },
  dipper: {
    standard: DIPPER_STANDARD,
    retracted: DIPPER_RETRACTED,
    extended: DIPPER_EXTENDED,
    totalTravelLengthMm: 6022,
    totalTravelClearanceMm: 3782,
  },
  excavator: {
    bucketCapacityM3: 0.24,
    bucketCapacityCoverM3: 0.18,
    kingPostTravelM: 0.9,
    reachToStabilizerM: 4.45,
    dipperTearoutKgf: 4000,
    tearoutExtendibleKgf: 5600,
  },
  cabin: 'ROPS & FOPS fully enclosed wide-view cabin with easy entry and exit',
  cabinProtection: 'ROPS & FOPS',
  optionalEquipment: [
    'Extendible dipper',
    'Forks over the bucket',
    'Quick coupler for excavator bucket',
    'Front joystick',
    'SRS system',
    'Sun visor',
    'Detachable magnet beacon light',
    'AC / HVAC',
    '6-in-1 loader bucket',
    'Rock breaker',
    'Excavator buckets (0.09, 0.12, 0.30 cu.m)',
    'Heavy-duty tyres (14.00 × 25)',
    'Telematics',
  ],
  excavatorBucketsM3: [0.09, 0.12, 0.3],
};

// ─────────────────────────────────────────────────────────────────────────────
// FORMA FSD 115 / FSD 124
// ─────────────────────────────────────────────────────────────────────────────

export const FSD: CompactorSpec = {
  kind: 'compactor',
  id: 'fsd',
  name: 'FORMA FSD 115 / FSD 124',
  model: 'FSD 115 / 124',
  short: 'FSD',
  type: 'Soil compactor',
  title: 'Soil Compactor',
  tagline: BRAND.compactorTagline,
  models: {
    fsd115: {
      name: 'FSD 115',
      lengthMm: 5400,
      drumShellMm: 25,
      drums: {
        std: { operatingWeightKg: 11000, drumModuleKg: 6500, tyreModuleKg: 4500, staticLinearLoadKgCm: 30.52, gradeabilityPct: 45 },
        dd: { operatingWeightKg: 11100, drumModuleKg: 6600, tyreModuleKg: 4500, staticLinearLoadKgCm: 30.98, gradeabilityPct: 55 },
        pd: { operatingWeightKg: 11900, drumModuleKg: 7400, tyreModuleKg: 4500, staticLinearLoadKgCm: 34.74, gradeabilityPct: 55 },
      },
      vibration: {
        high: { amplitudeMm: 1.85, frequencyHz: 40, centrifugalKn: 254, totalForceT: 32 },
        low: { amplitudeMm: 0.8, frequencyHz: 33, centrifugalKn: 176, totalForceT: 24 },
      },
    },
    fsd124: {
      name: 'FSD 124',
      lengthMm: 5720,
      drumShellMm: 32,
      drums: {
        std: { operatingWeightKg: 12000, drumModuleKg: 7400, tyreModuleKg: 4600, staticLinearLoadKgCm: 34.74, gradeabilityPct: 37 },
        dd: { operatingWeightKg: 12200, drumModuleKg: 7600, tyreModuleKg: 4600, staticLinearLoadKgCm: 35.68, gradeabilityPct: 44 },
        pd: { operatingWeightKg: 13000, drumModuleKg: 8400, tyreModuleKg: 4600, staticLinearLoadKgCm: 39.43, gradeabilityPct: 44 },
      },
      vibration: {
        high: { amplitudeMm: 1.8, frequencyHz: 40, centrifugalKn: 312, totalForceT: 38 },
        low: { amplitudeMm: 0.8, frequencyHz: 33, centrifugalKn: 212, totalForceT: 28 },
      },
    },
  },
  drumNames: { std: 'Standard', dd: 'Drum drive', pd: 'Pad foot' },
  drive: 'Hydrostatic drive',
  engine: {
    label: 'Mahindra MCVNC35TI110CE4',
    make: 'Mahindra',
    model: 'MCVNC35TI110CE4',
    emission: 'BS-IV / CEV Stage IV',
    description: '4-cylinder, water-cooled, turbocharged diesel engine',
    cylinders: 4,
    cooling: 'Water-cooled',
    afterTreatment: 'standard',
    powerHp: 110,
    powerKw: 81,
    ratedRpm: 2200,
  },
  pads: { count: 120, heightMm: 100, areaCm2: 146 },
  vibrationPads: 16,
  steering: {
    description: 'Hydrostatic steering',
    articulationDeg: 37,
    oscillationDeg: 10,
    turningRadiusMm: [3950, 6050],
  },
  propulsion: {
    axle: 'Infinitely variable planetary axle with limited slip differential',
    speed: '0–29 km/h',
    travel: 'Variable displacement axial piston pump and constant displacement motor',
    vibration: 'Variable displacement axial piston pump and constant displacement motor',
    steering: 'Gear pump with constant displacement',
    speedRanges: 2,
  },
  brakes: {
    service: 'Closed loop hydrostatic brakes on forward/reverse lever',
    parking: 'Spring applied, hydraulically released multi disc brake on the drum drive gear reducer & within the rear axle',
  },
  dimensions: {
    wheelbaseMm: 2980,
    overallWidthMm: 2285,
    drumDiameterMm: 1530,
    drumWidthMm: 2130,
    heightMm: 2340,
    heightOverCanopyMm: 3100,
    groundClearanceMm: 450,
    sideOverhangMm: 75,
  },
  tyres: [{ position: 'Rear', size: '23.1 × 26, 12 PR', asWritten: '23.1x26 (12PR)', count: 2, rig: { diameterM: 1.6, widthM: 0.56 } }],
  electrical: '12V - 150 AMP, DC',
  refill: { fuelTankL: 315, hydraulicTankL: 80, sumpL: 13.5, adBlueL: 20, coolantL: 13 },
  cluster: ['Engine oil pressure', 'Water temperature', 'Fuel gauge', 'RPM', 'Hour meter'],
  station: ['Vibration-proof operator platform', 'Adjustable operator seat', 'Lockable console cover', 'Rear-view mirror', 'Large canopy', 'All-round visibility (1\u00a0m by 1\u00a0m)'],
  structure: ['High-strength structural parts', 'Engine hood opens from ground level', 'Sealed electrical connectors'],
  optionalEquipment: ['Drum drive', 'Pad foot drum'],
};

// ─────────────────────────────────────────────────────────────────────────────
// Registry
// ─────────────────────────────────────────────────────────────────────────────

/** The cranes, from the smallest to the strongest. */
/** The pick & carry cranes by capacity. */
export const ALL_CRANES: readonly CraneSpec[] = [FC15, FE150, FC21, FE210, FEX360, FE250, FE300];
export const craneModel = (id: CraneModelId): CraneSpec => ALL_CRANES.find((m) => m.id === id)!;

const tonnes = ALL_CRANES.map((m) => m.capacityT);
const CRANES: CraneClass = {
  kind: 'crane',
  id: 'crane',
  name: 'FORMA mobile cranes',
  model: `${Math.min(...tonnes)}–${Math.max(...tonnes)} T`,
  short: 'Cranes',
  type: 'Mobile cranes',
  title: '4x4 pick & carry mobile cranes',
  tagline: BRAND.craneTagline,
  models: ALL_CRANES,
};

export const MACHINES: Record<ProductId, MachineSpec> = {
  crane: CRANES,
  fetc: FETC,
  fbl: FBL,
  fsd: FSD,
  ...TRACTORS,
};

/** The categories of the top bar and the cards. */
export const FORMA_ORDER: readonly FormaId[] = ['crane', 'fetc', 'fbl', 'fsd'];
/** Every FORMA machine with a page of its own, for tables and lists. */
export const ALL_FORMA: readonly FormaSpec[] = [...ALL_CRANES, FETC, FBL, FSD];
/** The product that a machine belongs to. */
export const productOfForma = (m: FormaSpec): FormaId => (m.kind === 'crane' ? 'crane' : m.id);

/** The machine on stage: for the cranes the chosen model. */
export function stageSpec(product: ProductId, crane: CraneModelId): StageSpec {
  const m = MACHINES[product];
  return m.kind === 'crane' ? craneModel(crane) : m;
}

export { TRACTOR_ORDER };

export const enginesOf = (m: FormaSpec): readonly EngineSpec[] => (m.kind === 'backhoe' ? m.engines : [m.engine]);

/** Every version of the compactor in leaflet order, for tables. */
export const compactorVersions = (m: CompactorSpec) =>
  (Object.keys(m.models) as CompactorModel[]).flatMap((model) =>
    (Object.keys(m.drumNames) as DrumType[]).map((drum) => ({ model, drum, figures: m.models[model].drums[drum] })),
  );

export function getBoomVariant(m: CraneSpec, variantId: string): BoomVariant {
  return m.boom.variants.find((v) => v.id === variantId) ?? m.boom.variants[0];
}

export function getLoadChart(m: CraneSpec, chartId: string): LoadChart {
  return m.loadCharts.find((c) => c.id === chartId) ?? m.loadCharts[0];
}

/** "15.5 m / 18.9 m optional": every boom on the leaflet, optional ones marked. */
export const boomHeights = (m: CraneSpec): string =>
  m.boom.variants
    .filter((v) => !v.slews)
    .map((v) => `${v.tipHeightM} m${v.optional ? ' optional' : ''}`)
    .join(' / ');

/** Longest published reach of the standard boom, then what a longer optional boom or the fly jib adds. */
export function boomReach(m: CraneSpec): string {
  const standard = m.boom.variants[0].loadChartId;
  const max = (own: boolean, jib: boolean) =>
    Math.max(0, ...m.loadCharts.filter((c) => (c.id === standard) === own).flatMap((c) => c.points.filter((p) => !!p.flyJib === jib).map((p) => p.reachM)));
  const reach = max(true, false);
  const longer = max(false, false);
  const jib = max(true, true);
  return `${reach} m${longer > reach ? ` / ${longer} m optional` : ''}${jib ? ` / ${jib} m with fly jib` : ''}`;
}

/** "1,825 mm", or "1,900 mm front / 1,800 mm rear". */
export function trackText(m: CraneSpec): string | undefined {
  const track = m.dimensions.wheelTrackMm;
  if (track === undefined) return undefined;
  return typeof track === 'number' ? fmt.mm(track) : `${fmt.mm(track[0])} front / ${fmt.mm(track[1])} rear`;
}

/** "Tata 497", leaving out a model that the leaflet does not name. */
export const engineName = (e: EngineSpec): string => `${e.make} ${e.model}`.trim();

/** "−7° to +70°", or nothing where the leaflet gives no range. */
export const luffingText = (m: CraneSpec): string | undefined => m.boom.luffing && `${m.boom.luffing.minDeg}° to +${m.boom.luffing.maxDeg}°`;

/** Short headline figure used by product cards / switcher. */
export function headlineFigure(m: MachineSpec): { value: string; label: string } {
  switch (m.kind) {
    case 'crane':
      return { value: m.model, label: 'Lifting capacity' };
    case 'truck':
      return { value: `${m.capacityT} T`, label: 'Lifting capacity' };
    case 'backhoe':
      return { value: `${m.engines.map((e) => e.powerHp).sort((a, b) => a - b).join(' / ')} HP`, label: 'Engine power' };
    case 'compactor':
      return { value: `${Object.values(m.models).map((v) => v.drums.std.operatingWeightKg / 1000).join(' / ')} T`, label: 'Operating weight' };
    case 'tractor':
      return { value: m.model, label: 'Engine power' };
  }
}

/** Supporting line on the product cards. */
export function cardMeta(m: MachineSpec): string {
  switch (m.kind) {
    case 'crane':
      return m.models.map((v) => fmt.name(v.model)).join(' · ');
    case 'truck':
      return `${Math.max(...m.boom.lengthsM)} m boom · ${m.engine.powerHp} HP`;
    case 'backhoe':
      return `${fmt.kg(m.operatingWeightKg)} · ${m.maxSpeedKmh} km/h`;
    case 'compactor':
      return `${Object.values(m.models).map((v) => v.vibration.high.centrifugalKn).join(' / ')} kN · ${m.engine.powerHp} HP`;
    case 'tractor':
      return m.models.length > 1 ? m.models.map((v) => v.name.replace(/^(DI|ACE) | NG$/g, '')).join(' · ') : m.models[0].name;
  }
}

export const fmt = {
  /** Keeps a model number on one line: "FBL 96" never breaks into "FBL" / "96". */
  name: (s: string) => s.replace(/(FBL|FSD|FEX?|FETC) (?=\d)/g, '$1\u00a0').replace(/ \/ /g, '\u00a0/ '),
  // Figure and unit are joined by a no-break space, so they never end up on two lines.
  kg: (n: number) => `${grouped(n)}\u00a0kg`,
  mm: (n: number) => `${grouped(Math.round(n))}\u00a0mm`,
  m: (n: number, d = 1) => `${n.toFixed(d)}\u00a0m`,
  kgf: (n: number) => `${grouped(n)}\u00a0kgf`,
  /** "100 HP (74.5 kW) @ 2200 RPM", leaving out what the leaflet does not give. */
  power: (e: EngineSpec, unit = 'RPM') =>
    `${e.powerHp}\u00a0HP${e.powerKw ? ` (${e.powerKw}\u00a0kW)` : ''}${e.ratedRpm ? ` @\u00a0${e.ratedRpm}\u00a0${unit}` : ''}`,
  /** Capacity as printed on the load charts: 20.0, 12.5, 1.25. */
  t: (n: number) => `${Number.isInteger(n) ? n.toFixed(1) : +n.toFixed(2)}\u00a0T`,
};
