/**
 * FORMA machine dataset — the single source of truth for every figure rendered in
 * the UI, the live HUD telemetry, the load-chart lookups and the procedural rigs.
 *
 * All values are checked against the FORMA leaflets, which outrank every other source:
 * "Forma FC-15.pdf", "leaflet Forma FC-21.pdf" (FC21/04/24), "soil
 * compactor_landscape_18March.pdf" and, for the backhoe, "Forma Backhoe Loader.pdf"
 * (FBL100&96/08/25), which supersedes "Forma Backhoe 4x4_18March.pdf" (FBL96/02/24).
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
 *  - "5600 kgf" is printed under "Extendable" on the row for reach to the stabilizer, a
 *    distance. It is a force on the wrong row, so it is NOT published until confirmed.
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
 * Open questions for FORMA: units of pad height (shown as mm) and working/travel speed
 * (printed as "0-29"; shown as km/h), and whether the FSD 115 DD climbs 45 % or 55 % (the
 * cell border is off; like the FSD 124 DD it is listed with the pad foot drum).
 */

import { grouped } from '../lib/text';
import { TRACTOR_ORDER, TRACTORS, type TractorId, type TractorSpec } from './tractors';

export type FormaId = 'fc15' | 'fc21' | 'fbl' | 'fsd';
export type ProductId = FormaId | TractorId;
export type MachineKind = 'crane' | 'backhoe' | 'compactor' | 'tractor';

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
  cylinders: number;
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

export interface BoomVariant {
  id: string;
  label: string;
  description: string;
  sections: 3 | 4;
  /** Height used to calibrate rig geometry and HUD telemetry. */
  tipHeightM: number;
  heightNote?: string;
  /** Listed under "Optional equipment" on the leaflet. */
  optional?: boolean;
  loadChartId: string;
}

export interface CraneSpec extends MachineIdentity {
  kind: 'crane';
  id: 'fc15' | 'fc21';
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
    creepSpeedKmh: number;
    gradeabilityPct: number;
    gradeabilityNote: string;
  };
  dimensions: {
    wheelbaseMm: number;
    wheelTrackMm: number;
    groundClearanceMm?: number;
    /** Overall width on the load-chart drawing. */
    overallWidthM: number;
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
    luffMinDeg: number;
    luffMaxDeg: number;
    variants: BoomVariant[];
  };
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
    manualExtensionMaxT: number;
    notes: string[];
  };
  electrical: string;
  safety: string[];
  standardEquipment: string[];
  optionalEquipment: string[];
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

/** The FORMA machines; their leaflets share one structure of engines and equipment. */
export type FormaSpec = CraneSpec | BackhoeSpec | CompactorSpec;
export type MachineSpec = FormaSpec | TractorSpec;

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
  /** Back page of the newest leaflet (08/25). The 2024 ones still print Surajkund. */
  headquarters: {
    title: 'Marketing H.Q.',
    address: 'Plot No. 7, 2nd Floor, L.S.C., Pocket-H Market, Sarita Vihar, New Delhi - 110076, India',
    phone: '+91 9810462164',
    email: 'info@forma-international.com',
  },
} as const;

// Shared crane equipment lists: both leaflets print the same items.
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

/** Optional equipment common to both cranes; each spec adds its boom (and engines). */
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
    luffMinDeg: -7,
    luffMaxDeg: 70,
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
    luffMinDeg: -7,
    luffMaxDeg: 70,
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
  safety: CRANE_SAFETY,
  standardEquipment: CRANE_STANDARD_EQUIPMENT,
  optionalEquipment: ['3-part slotted boom (12.1 m height)', ...CRANE_OPTIONAL_EQUIPMENT],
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

export const MACHINES: Record<ProductId, MachineSpec> = {
  fc15: FC15,
  fc21: FC21,
  fbl: FBL,
  fsd: FSD,
  ...TRACTORS,
};

export const FORMA_MACHINES: Record<FormaId, FormaSpec> = { fc15: FC15, fc21: FC21, fbl: FBL, fsd: FSD };
export const FORMA_ORDER: readonly FormaId[] = ['fc15', 'fc21', 'fbl', 'fsd'];
export { TRACTOR_ORDER };

export function getMachine(id: ProductId): MachineSpec {
  return MACHINES[id];
}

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
  m.boom.variants.map((v) => `${v.tipHeightM} m${v.optional ? ' optional' : ''}`).join(' / ');

/** Longest published reach, kept apart from the row that needs the fly jib. */
export function boomReach(m: CraneSpec): string {
  const points = m.loadCharts.flatMap((c) => c.points);
  const max = (jib: boolean) => Math.max(0, ...points.filter((p) => !!p.flyJib === jib).map((p) => p.reachM));
  return `${max(false)} m${max(true) ? ` / ${max(true)} m with fly jib` : ''}`;
}

/** Short headline figure used by product cards / switcher. */
export function headlineFigure(m: MachineSpec): { value: string; label: string } {
  switch (m.kind) {
    case 'crane':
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
      return `${fmt.kg(m.operatingWeightKg)} · ${m.engine.powerHp} HP`;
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
  name: (s: string) => s.replace(/(FBL|FSD) (?=\d)/g, '$1\u00a0').replace(/ \/ /g, '\u00a0/ '),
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
