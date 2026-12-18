import type { CylinderCount } from '../lib/engineCycle';
import { grouped } from '../lib/text';
import type { MachineIdentity } from './machines';

/**
 * ACE tractor dataset: twelve models in four power classes. Every figure comes from the
 * model's leaflet and was checked against the page twice. A figure the leaflet does not
 * print is left out here and shown as a dash. Lengths are in millimetres, also where the
 * leaflet prints metres, so nothing is rounded.
 *
 * Decisions that cannot be seen from the figures:
 *  - DI 7575 (12/17) and ACE 7575 (04/21) are one tractor; the newer leaflet supplies all figures.
 *  - DI 350 NG and DI 450 NG: the blue export version (06/17) for both drives, the version
 *    SAW Motors sells. The orange 02/25 leaflets describe the Indian version.
 *  - DI 7500: the leaflet prints turning diameters without brakes of 10.4 (L) / 10.1 (R) m
 *    for the 2WD and 9.66 (L) / 9.81 (R) m for the 4WD. The 2WD turns tighter on every other
 *    model, so the columns are probably swapped. Not published until ACE confirms.
 *  - VEER 3000: no gearbox, speeds, lift capacity, turning circle, clearance or refill
 *    figures. The battery unit is misprinted as "AW", and no alternator amps are given.
 *  - DI 305 NG and DI 854 NG: ACE's own leaflets in Hindi (09/21), from ace-cranes.com. They
 *    print the turning radius. The DI 305 NG has two, "2.94 m 3.2 m (with brakes)", without
 *    saying which side or whether the second one is meant without brakes; both are shown. Its
 *    130 Nm are printed as torque at the PTO.
 *  - DI 305 NG (2 cylinders) and DI 350 NG (3 cylinders) are easily mixed up, so lists that
 *    hold both name the cylinders.
 */

export type TractorId = 'ace26' | 'ace50' | 'ace75' | 'ace98';
export type TractorModelId = 'veer3000' | 'di305' | 'di854' | 'di350' | 'di450' | 'di550' | 'di6565' | 'ace6500' | 'ace7575' | 'di7500' | 'ace9000' | 'ace100';
export type DriveType = '2wd' | '4wd';

export interface TractorEngine {
  make: string;
  model: string;
  powerHp: number;
  powerKw?: number;
  cylinders: CylinderCount;
  /** As printed; the VEER 3000 leaflet does not say. */
  aspiration?: string;
  turbo: boolean;
  boreMm: number;
  strokeMm: number;
  displacementCc: number;
  ratedRpm?: number;
  maxTorqueNm?: number;
  maxTorqueRpm?: string;
  idle?: string;
  coldStartKit: boolean;
}

/** Figures that depend on the driven axles. */
export interface DriveFigures {
  weightKg: number;
  weightNote?: string;
  wheelbaseMm: number;
  lengthMm: number;
  widthMm?: number;
  heightMm: number;
  heightNote?: string;
  clearanceMm?: number;
  /** Left out on the VEER 3000, whose leaflet does not say. */
  steering?: string;
  /** Ply ratings stand apart from the size, where a leaflet prints them. */
  tyres: { front: string; rear: string; rearOption?: string; ply?: readonly [front: string, rear: string] };
  /** One value, or the smallest and the largest setting. */
  trackMm?: { front: readonly number[]; rear: readonly number[] };
  /** Turning diameter, steering left and right. */
  turningMm: { withBrakes?: LeftRight; withoutBrakes?: LeftRight };
  steeringOilL?: number;
  hydraulicOilL?: number;
  hydraulicOilNote?: string;
  frontWeight?: string;
}

export interface LeftRight {
  l: number;
  r: number;
  /** As printed, where the leaflet gives the radius and no side. The diameters follow from it. */
  radiusM?: readonly number[];
}

export interface TractorModel {
  id: TractorModelId;
  /** Address of its page: /ace/<slug>/ */
  slug: string;
  name: string;
  /** Number on the hood and in narrow columns. */
  short: string;
  /** What sets it apart, without figures: those are generated. */
  highlight: string;
  leaflet: string;
  engine: TractorEngine;
  clutch: string;
  gears?: { forward: number; reverse: number; type?: string };
  finalDrive?: string;
  diffLock?: string;
  frontAxle?: string;
  pto: { speeds: string; rpm: number; actuation?: string; hp?: number; torqueNm?: number; splines?: number };
  speed?: { min: string; max: string; atRpm?: number; note?: string; reverse?: { min: string; max: string } };
  brakes: { service: string; actuation?: string; parking?: string };
  hydraulics: { draftControl: string; linkage?: string; spoolValves?: string; auxiliary?: string; liftKg?: readonly number[]; pumpLpm?: number; system?: string };
  electrical: { battery: string; alternator: string; socket?: string; dcv?: string };
  fuelTankL?: number;
  engineOilL?: number;
  trailerHitch?: string;
  seat?: string;
  fuelGauge?: string;
  towHook?: string;
  rops?: string;
  rearWeight?: string;
  features?: readonly string[];
  suitableFor?: readonly string[];
  /** Width of the rotavator that the leaflet recommends, in feet: the tool shown in Chapter 3. */
  rotavatorFt?: number;
  drives: Partial<Record<DriveType, DriveFigures>>;
  /** How the 3D model is dressed; read off the cover photo. */
  look: {
    livery: 'blue' | 'orange';
    station: 'open' | 'canopy' | 'cabin';
    fender: 'flat' | 'round';
    /** Hanging front weights on the carrier, and whether they are standard. */
    weights: { count: number; standard: boolean };
  };
}

export interface TractorSpec extends MachineIdentity {
  kind: 'tractor';
  id: TractorId;
  models: readonly TractorModel[];
}

const ACE_ENGINE = { make: 'ACE', boreMm: 105, coldStartKit: true } as const;
const THREE = { ...ACE_ENGINE, cylinders: 3, aspiration: 'Naturally aspirated', turbo: false } as const;
const FOUR = { ...ACE_ENGINE, cylinders: 4, strokeMm: 118, displacementCc: 4088, ratedRpm: 2200 } as const;
const PAWL = 'Hand brake, pawl and ratchet type';
const MECHANICAL = 'Mechanically actuated';
const SOCKET = 'Seven pin (round)';
const HAND_PTO = 'Mechanically actuated, hand operated';
const SMV_SEAT = 'Horizontally adjustable, with SMV emblem';
const CARRIER = 'Front weight carrier (hanging weight optional)';
const CARRIER_2017 = 'Front weight carrier (front weight optional)';

const VEER_3000: TractorModel = {
  id: 'veer3000',
  slug: 'veer-3000',
  name: 'VEER 3000',
  short: '3000',
  highlight: 'The smallest, for orchards and narrow rows',
  leaflet: 'Veer3000-DOM/10/23',
  engine: { make: 'Mitsubishi', model: 'MVS3L2', powerHp: 26, powerKw: 19.9, cylinders: 3, turbo: false, boreMm: 78, strokeMm: 92, displacementCc: 1318, maxTorqueNm: 79.4, maxTorqueRpm: '1800', coldStartKit: false },
  clutch: 'Single clutch',
  pto: { speeds: '540 / 540E', rpm: 540, actuation: 'Mechanically operated' },
  brakes: { service: 'Oil immersed disc brakes', parking: 'Hand operated' },
  hydraulics: { draftControl: 'Yes' },
  electrical: { battery: '12 V, 65 Ah', alternator: '12 V', socket: SOCKET, dcv: 'Yes, dual port' },
  rops: 'Optional',
  rearWeight: 'No',
  features: ['High torque', 'Faster acceleration', 'Projector head lamps', 'Oil immersed brakes', 'Down draft exhaust', 'LED DRL guide lights'],
  suitableFor: ['3ft rotavator', '5 tyne cultivator', '6x4x2 trolley', 'Sprayer suitable for 26HP'],
  rotavatorFt: 3,
  drives: {
    '4wd': {
      weightKg: 1000,
      wheelbaseMm: 1365,
      lengthMm: 2710,
      widthMm: 1170,
      heightMm: 1355,
      tyres: { front: '6.00-12', rear: '8.3-20' },
      trackMm: { front: [940], rear: [870] },
      turningMm: {},
      frontWeight: CARRIER,
    },
  },
  look: { livery: 'orange', station: 'open', fender: 'round', weights: { count: 3, standard: false } },
};

/** What the DI 305 NG and the DI 854 NG have in common: their leaflets are of one series (09/21). */
const LIGHT_NG = {
  clutch: 'Single dry clutch, 280 mm',
  gears: { forward: 8, reverse: 2 },
  finalDrive: 'Direct rear axle',
  frontAxle: 'Rigid',
  speed: { min: '2.29', max: '27.78', note: 'with 12.4x28 tyres', reverse: { min: '2.86', max: '11.31' } },
  hydraulics: { draftControl: 'Automatic depth and draft control, live hydraulics, with mix mode', liftKg: [1200] },
  electrical: { battery: '12 V, 75 Ah, maintenance free', alternator: '12 V, 42 A' },
  fuelTankL: 55,
  look: { livery: 'blue', station: 'open', fender: 'flat', weights: { count: 0, standard: false } },
} as const;

/** Captions of the pictures in both leaflets. */
const LIGHT_FEATURES = ['Dry type air cleaner', 'Meter console', '1800 rpm: high torque, less engine wear', 'High fuel efficiency'] as const;

const DI_305: TractorModel = {
  ...LIGHT_NG,
  id: 'di305',
  slug: 'di-305-ng',
  name: 'DI 305 NG',
  short: '305',
  highlight: 'Two large cylinders at a low engine speed, made for haulage',
  leaflet: 'Tractor/DI-305/9/21',
  engine: { make: 'ACE', model: 'A25', powerHp: 25.7, cylinders: 2, aspiration: 'Naturally aspirated', turbo: false, boreMm: 105, strokeMm: 118, displacementCc: 2044, ratedRpm: 1800, coldStartKit: false },
  pto: { speeds: '540', rpm: 540, hp: 23.8, torqueNm: 130, splines: 6 },
  brakes: { service: 'Dry disc brakes (serviceable)' },
  features: LIGHT_FEATURES,
  suitableFor: ['Heavy haulage'],
  drives: {
    '2wd': {
      weightKg: 1780,
      weightNote: 'with oil',
      wheelbaseMm: 1855,
      lengthMm: 3550,
      widthMm: 1700,
      heightMm: 2270,
      clearanceMm: 395,
      steering: 'Single drop arm',
      tyres: { front: '6.00x16', rear: '12.4x28', ply: ['8 PR', '12 PR'] },
      turningMm: { withBrakes: { l: 6400, r: 5880, radiusM: [2.94, 3.2] } },
    },
  },
};

const DI_854: TractorModel = {
  ...LIGHT_NG,
  id: 'di854',
  slug: 'di-854-ng',
  name: 'DI 854 NG',
  short: '854',
  highlight: 'A big tractor for a small farm, strong enough for a 6 ft rotavator',
  leaflet: 'Tractor/DI-854/9/21',
  engine: { make: 'ACE', model: 'A30', powerHp: 32, cylinders: 3, aspiration: 'Naturally aspirated', turbo: false, boreMm: 105, strokeMm: 110, displacementCc: 2858, ratedRpm: 1800, maxTorqueNm: 155, coldStartKit: false },
  pto: { speeds: '540', rpm: 540, splines: 6 },
  brakes: { service: 'Dry disc brakes (serviceable) / oil immersed disc brakes (optional)' },
  features: LIGHT_FEATURES,
  suitableFor: ['6 ft rotavator', 'Haulage'],
  rotavatorFt: 6,
  drives: {
    '2wd': {
      weightKg: 1920,
      weightNote: 'with oil',
      wheelbaseMm: 1960,
      lengthMm: 3650,
      widthMm: 1700,
      heightMm: 2300,
      clearanceMm: 395,
      steering: 'Single drop arm',
      tyres: { front: '6.00x16', rear: '12.4x28', rearOption: '13.6x28' },
      turningMm: { withBrakes: { l: 6200, r: 6200, radiusM: [3.1] } },
    },
  },
};

const DI_350: TractorModel = {
  id: 'di350',
  slug: 'di-350-ng',
  name: 'DI 350 NG',
  short: '350',
  highlight: 'The light all-rounder for farm and transport work',
  leaflet: 'DI 350NG-EXP/06/17',
  engine: { ...THREE, model: 'A40', powerHp: 40, powerKw: 29.4, strokeMm: 110, displacementCc: 2858, ratedRpm: 1800, maxTorqueNm: 180, maxTorqueRpm: '1200' },
  clutch: 'Single / dual clutch (optional)',
  gears: { forward: 8, reverse: 2, type: 'Sliding mesh' },
  pto: { speeds: '540', rpm: 540, actuation: HAND_PTO },
  speed: { min: '2.40', max: '28.71', atRpm: 1800 },
  brakes: { service: 'Dry disc brakes / oil immersed brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', spoolValves: '1', auxiliary: '1SA + 1DA', liftKg: [1200] },
  electrical: { battery: '12 V, 88 Ah', alternator: '12 V, 42 A', socket: SOCKET },
  fuelTankL: 55,
  engineOilL: 7,
  trailerHitch: 'Optional (fixed type)',
  seat: SMV_SEAT,
  fuelGauge: 'Yes',
  towHook: 'Yes',
  drives: {
    '2wd': {
      weightKg: 1930,
      wheelbaseMm: 1960,
      lengthMm: 3660,
      widthMm: 1740,
      heightMm: 2300,
      heightNote: 'up to exhaust pipe',
      clearanceMm: 420,
      steering: 'Mechanical',
      tyres: { front: '6.00-16', rear: '13.6-28' },
      trackMm: { front: [1265, 1495], rear: [1365, 1905] },
      turningMm: { withBrakes: { l: 6420, r: 6030 }, withoutBrakes: { l: 7210, r: 7120 } },
      steeringOilL: 0.8,
      hydraulicOilL: 52,
      hydraulicOilNote: 'with dry disc brakes',
      frontWeight: 'No',
    },
    '4wd': {
      weightKg: 2170,
      wheelbaseMm: 2060,
      lengthMm: 3740,
      widthMm: 1740,
      heightMm: 2300,
      heightNote: 'up to exhaust pipe',
      clearanceMm: 370,
      steering: 'Power',
      tyres: { front: '8.00-18', rear: '13.6-28' },
      trackMm: { front: [1290], rear: [1365, 1905] },
      turningMm: { withBrakes: { l: 8750, r: 8600 }, withoutBrakes: { l: 9650, r: 9400 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      hydraulicOilNote: 'with oil immersed brakes',
      frontWeight: CARRIER_2017,
    },
  },
  look: { livery: 'blue', station: 'open', fender: 'flat', weights: { count: 6, standard: false } },
};

const DI_450: TractorModel = {
  id: 'di450',
  slug: 'di-450-ng',
  name: 'DI 450 NG',
  short: '450',
  highlight: 'More power, and a choice of two lift capacities',
  leaflet: 'DI 450NG-EXP/06/17',
  engine: { ...THREE, model: 'A45', powerHp: 45, powerKw: 33.1, strokeMm: 110, displacementCc: 2858, ratedRpm: 2000, maxTorqueNm: 185, maxTorqueRpm: '1200' },
  clutch: 'Single, dual clutch optional',
  gears: { forward: 8, reverse: 2, type: 'Sliding mesh' },
  diffLock: 'Mechanical',
  pto: { speeds: '540', rpm: 540, actuation: HAND_PTO },
  speed: { min: '2.44', max: '31.9', atRpm: 2000, note: 'with 13.6x28 tyres' },
  brakes: { service: 'Dry disc brakes / oil immersed brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', spoolValves: '1', auxiliary: '1SA + 1DA', liftKg: [1200, 1800] },
  electrical: { battery: '12 V, 88 Ah', alternator: '12 V, 42 A', socket: SOCKET },
  fuelTankL: 55,
  engineOilL: 7,
  trailerHitch: 'Optional (fixed type)',
  seat: SMV_SEAT,
  fuelGauge: 'Yes',
  towHook: 'Yes',
  drives: {
    '2wd': {
      weightKg: 1950,
      wheelbaseMm: 1960,
      lengthMm: 3660,
      widthMm: 1740,
      heightMm: 2300,
      heightNote: 'up to exhaust pipe',
      clearanceMm: 425,
      steering: 'Mechanical',
      tyres: { front: '6.00-16', rear: '13.6x28', rearOption: '14.9x28' },
      trackMm: { front: [1250, 1485], rear: [1365, 1880] },
      turningMm: { withBrakes: { l: 6420, r: 6030 }, withoutBrakes: { l: 7210, r: 7120 } },
      steeringOilL: 0.8,
      hydraulicOilL: 52,
      hydraulicOilNote: 'with dry disc brakes',
      frontWeight: 'No',
    },
    '4wd': {
      weightKg: 2170,
      wheelbaseMm: 2060,
      lengthMm: 3740,
      widthMm: 1740,
      heightMm: 2300,
      heightNote: 'up to exhaust pipe',
      clearanceMm: 370,
      steering: 'Power',
      tyres: { front: '8.00-18', rear: '13.6x28', rearOption: '14.9x28' },
      trackMm: { front: [1290], rear: [1365, 1880] },
      turningMm: { withBrakes: { l: 8750, r: 8600 }, withoutBrakes: { l: 9650, r: 9400 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      hydraulicOilNote: 'with oil immersed brakes',
      frontWeight: CARRIER_2017,
    },
  },
  look: { livery: 'blue', station: 'open', fender: 'flat', weights: { count: 6, standard: false } },
};

const DI_550: TractorModel = {
  id: 'di550',
  slug: 'di-550-ng',
  name: 'DI 550 NG',
  short: '550',
  highlight: 'A larger engine, with power steering and oil immersed brakes on both versions',
  leaflet: 'DI 550NG-EXP/06/17',
  engine: { ...THREE, model: 'A50', powerHp: 49.5, powerKw: 36.4, strokeMm: 118, displacementCc: 3066, ratedRpm: 2100, maxTorqueNm: 200, maxTorqueRpm: '1200' },
  clutch: 'Dual clutch',
  gears: { forward: 8, reverse: 2, type: 'Sliding mesh' },
  diffLock: 'Mechanical',
  pto: { speeds: '540', rpm: 540, actuation: HAND_PTO },
  speed: { min: '2.50', max: '32.5', atRpm: 2100, note: 'with 14.9x28 tyres' },
  brakes: { service: 'Oil immersed brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', spoolValves: '1', auxiliary: '1SA + 1DA', liftKg: [1800] },
  electrical: { battery: '12 V, 88 Ah', alternator: '12 V, 42 A', socket: SOCKET },
  fuelTankL: 55,
  engineOilL: 7,
  trailerHitch: 'Optional (fixed type)',
  seat: SMV_SEAT,
  fuelGauge: 'Yes',
  towHook: 'Yes',
  drives: {
    '2wd': {
      weightKg: 2010,
      wheelbaseMm: 1960,
      lengthMm: 3660,
      widthMm: 1830,
      heightMm: 2300,
      clearanceMm: 430,
      steering: 'Power',
      tyres: { front: '7.50-16', rear: '14.9x28' },
      trackMm: { front: [1260, 1500], rear: [1360, 1805] },
      turningMm: { withBrakes: { l: 6080, r: 5910 }, withoutBrakes: { l: 6970, r: 6870 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      frontWeight: CARRIER_2017,
    },
    '4wd': {
      weightKg: 2340,
      wheelbaseMm: 2050,
      lengthMm: 3790,
      widthMm: 1835,
      heightMm: 2360,
      clearanceMm: 341,
      steering: 'Power',
      tyres: { front: '8.00-18', rear: '13.6x28', rearOption: '14.9x28' },
      trackMm: { front: [1290], rear: [1430] },
      turningMm: { withBrakes: { l: 8900, r: 8760 }, withoutBrakes: { l: 9700, r: 9560 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      frontWeight: CARRIER_2017,
    },
  },
  look: { livery: 'blue', station: 'open', fender: 'flat', weights: { count: 2, standard: false } },
};

const DI_6565: TractorModel = {
  id: 'di6565',
  slug: 'di-6565',
  name: 'DI 6565',
  short: '6565',
  highlight: 'The first with four cylinders, and a simple sliding mesh gearbox',
  leaflet: 'DI 6565-EXP/06/17',
  engine: { ...FOUR, model: 'A65', powerHp: 61.2, powerKw: 45, aspiration: 'Naturally aspirated', turbo: false, maxTorqueNm: 255, maxTorqueRpm: '1450' },
  clutch: 'Dual clutch',
  gears: { forward: 8, reverse: 2, type: 'Sliding mesh' },
  pto: { speeds: '540', rpm: 540, actuation: HAND_PTO },
  speed: { min: '2.90', max: '35.10', atRpm: 2200 },
  brakes: { service: 'Oil immersed brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', spoolValves: '1', auxiliary: '1SA + 1DA', liftKg: [1800] },
  electrical: { battery: '12 V, 88 Ah', alternator: '12 V, 42 A', socket: SOCKET, dcv: 'Yes' },
  fuelTankL: 65,
  engineOilL: 12,
  trailerHitch: 'Optional (rotating type)',
  seat: SMV_SEAT,
  fuelGauge: 'Yes',
  towHook: 'Yes',
  rearWeight: 'Optional',
  drives: {
    '2wd': {
      weightKg: 2280,
      wheelbaseMm: 2130,
      lengthMm: 3845,
      widthMm: 1940,
      heightMm: 2340,
      clearanceMm: 465,
      steering: 'Power',
      tyres: { front: '7.50-16', rear: '16.9-28' },
      trackMm: { front: [1395, 1505], rear: [1390, 2060] },
      turningMm: { withBrakes: { l: 7240, r: 7500 }, withoutBrakes: { l: 8000, r: 8240 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      frontWeight: CARRIER_2017,
    },
    '4wd': {
      weightKg: 2545,
      wheelbaseMm: 2390,
      lengthMm: 4210,
      widthMm: 1980,
      heightMm: 2420,
      clearanceMm: 400,
      steering: 'Power',
      tyres: { front: '9.50-24', rear: '16.9-28' },
      trackMm: { front: [1460], rear: [1565] },
      turningMm: { withBrakes: { l: 9330, r: 9530 }, withoutBrakes: { l: 10130, r: 10300 } },
      steeringOilL: 2.75,
      hydraulicOilL: 55,
      frontWeight: CARRIER_2017,
    },
  },
  look: { livery: 'blue', station: 'open', fender: 'flat', weights: { count: 4, standard: false } },
};

const ACE_6500: TractorModel = {
  id: 'ace6500',
  slug: 'ace-6500',
  name: 'ACE 6500',
  short: '6500',
  highlight: 'Shuttle gearbox, two PTO speeds and a canopy',
  leaflet: 'DI 6500NG-EXP/05/19',
  engine: { ...FOUR, model: 'A65', powerHp: 61.2, powerKw: 45, aspiration: 'Naturally aspirated', turbo: false, maxTorqueNm: 255, maxTorqueRpm: '1450' },
  clutch: 'Double clutch',
  gears: { forward: 12, reverse: 12, type: 'Synchromesh with F/R synchro shuttle' },
  pto: { speeds: '540 / 540E', rpm: 540, actuation: HAND_PTO },
  speed: { min: '1.50', max: '30.85', atRpm: 2200 },
  brakes: { service: 'Oil immersed disc brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', auxiliary: '1SA + 1DA', liftKg: [2200] },
  electrical: { battery: '12 V, 88 Ah', alternator: '12 V, 65 A', socket: SOCKET, dcv: 'Yes' },
  fuelTankL: 65,
  engineOilL: 12,
  trailerHitch: 'Optional (rotating type)',
  seat: 'Horizontally adjustable',
  fuelGauge: 'Yes',
  towHook: 'Yes',
  rearWeight: 'Yes',
  drives: {
    '2wd': {
      weightKg: 2600,
      wheelbaseMm: 2135,
      lengthMm: 3990,
      widthMm: 1940,
      heightMm: 2600,
      clearanceMm: 400,
      steering: 'Power',
      tyres: { front: '7.50x16', rear: '16.9x28' },
      trackMm: { front: [1390, 1505], rear: [1420, 1975] },
      turningMm: { withBrakes: { l: 7260, r: 7130 }, withoutBrakes: { l: 8420, r: 8570 } },
      steeringOilL: 2.75,
      hydraulicOilL: 45,
      frontWeight: CARRIER,
    },
    '4wd': {
      weightKg: 2785,
      wheelbaseMm: 2235,
      lengthMm: 3990,
      widthMm: 1940,
      heightMm: 2600,
      clearanceMm: 380,
      steering: 'Power',
      tyres: { front: '9.5x24', rear: '16.9x28' },
      trackMm: { front: [1430, 1890], rear: [1420, 1975] },
      turningMm: { withBrakes: { l: 7989, r: 7780 }, withoutBrakes: { l: 9003, r: 8790 } },
      steeringOilL: 2.75,
      hydraulicOilL: 45,
      frontWeight: CARRIER,
    },
  },
  look: { livery: 'blue', station: 'canopy', fender: 'round', weights: { count: 4, standard: false } },
};

const ACE_7575: TractorModel = {
  id: 'ace7575',
  slug: 'ace-7575',
  name: 'ACE 7575',
  short: '7575',
  highlight: 'Turbo power on two driven wheels, tall rear tyres, the highest top speed',
  leaflet: 'ACE 7575-EXP/04/21',
  engine: { ...FOUR, model: 'A75TC', powerHp: 74.8, powerKw: 55, aspiration: 'Turbocharged', turbo: true, maxTorqueNm: 305, maxTorqueRpm: '1450', coldStartKit: false },
  clutch: 'Dual clutch',
  gears: { forward: 8, reverse: 2, type: 'Sliding mesh' },
  pto: { speeds: '540', rpm: 540, actuation: 'Mechanically actuated, hand operated; foot operated, pressed downward to disengage' },
  speed: { min: '3.17', max: '38.28', atRpm: 2200 },
  brakes: { service: 'Oil immersed brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', spoolValves: '1', auxiliary: '1SA + 1DA', liftKg: [2000] },
  electrical: { battery: '12 V, 110 Ah', alternator: '12 V, 42 A', socket: SOCKET, dcv: 'Yes' },
  fuelTankL: 65,
  engineOilL: 12,
  trailerHitch: 'Optional',
  seat: SMV_SEAT,
  fuelGauge: 'Yes',
  towHook: 'No',
  rearWeight: 'One each side',
  drives: {
    '2wd': {
      weightKg: 2600,
      wheelbaseMm: 2130,
      lengthMm: 4035,
      widthMm: 1880,
      heightMm: 2685,
      clearanceMm: 420,
      steering: 'Power',
      tyres: { front: '7.50-16', rear: '13.6x38' },
      trackMm: { front: [1395, 1505], rear: [1493] },
      turningMm: { withBrakes: { l: 6820, r: 6870 }, withoutBrakes: { l: 7880, r: 8000 } },
      steeringOilL: 1.8,
      hydraulicOilL: 53,
      frontWeight: 'Front weight carrier with 4 hanging weights',
    },
  },
  look: { livery: 'blue', station: 'canopy', fender: 'round', weights: { count: 4, standard: true } },
};

const DI_7500: TractorModel = {
  id: 'di7500',
  slug: 'di-7500',
  name: 'DI 7500',
  short: '7500',
  highlight: 'Turbo engine with a shuttle gearbox and two PTO speeds, in 2WD or 4WD',
  leaflet: 'ACE DI 7500',
  engine: { ...FOUR, model: 'A75 TC', powerHp: 74.8, powerKw: 55, aspiration: 'Turbocharged', turbo: true, maxTorqueNm: 305, maxTorqueRpm: '1450' },
  clutch: 'Dual clutch',
  gears: { forward: 12, reverse: 12, type: 'Synchro shuttle' },
  pto: { speeds: '540 / 540E', rpm: 540, actuation: HAND_PTO },
  speed: { min: '1.52', max: '31.25', atRpm: 2200 },
  brakes: { service: 'Oil immersed disc brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', auxiliary: '1SA + 1DA', liftKg: [2200] },
  electrical: { battery: '12 V, 110 Ah', alternator: '12 V, 65 A', socket: SOCKET, dcv: 'Yes' },
  fuelTankL: 65,
  engineOilL: 12,
  trailerHitch: 'Optional (rotating type)',
  seat: 'Horizontally adjustable',
  fuelGauge: 'Yes',
  towHook: 'Yes',
  rearWeight: 'Optional',
  drives: {
    '2wd': {
      weightKg: 2650,
      wheelbaseMm: 2135,
      lengthMm: 3890,
      widthMm: 2010,
      heightMm: 2650,
      clearanceMm: 430,
      steering: 'Power',
      tyres: { front: '7.50-16', rear: '16.9-30' },
      trackMm: { front: [1350, 1710], rear: [1430, 1910] },
      turningMm: {},
      steeringOilL: 2,
      hydraulicOilL: 40,
      frontWeight: CARRIER,
    },
    '4wd': {
      weightKg: 2841,
      wheelbaseMm: 2235,
      lengthMm: 3990,
      widthMm: 2010,
      heightMm: 2650,
      clearanceMm: 405,
      steering: 'Power',
      tyres: { front: '11.2-24', rear: '16.9-30' },
      trackMm: { front: [1470, 1830], rear: [1440, 1910] },
      turningMm: {},
      steeringOilL: 2,
      hydraulicOilL: 40,
      frontWeight: CARRIER,
    },
  },
  look: { livery: 'blue', station: 'canopy', fender: 'round', weights: { count: 6, standard: false } },
};

const ACE_9000: TractorModel = {
  id: 'ace9000',
  slug: 'ace-9000',
  name: 'ACE 9000',
  short: '9000',
  highlight: 'Intercooled turbo engine, 4WD and a ROPS canopy',
  leaflet: 'DI 9000-EXP/03/22',
  engine: { ...FOUR, model: 'A90 TC', powerHp: 88.4, powerKw: 65, aspiration: 'Turbocharged with intercooler', turbo: true, maxTorqueNm: 355, maxTorqueRpm: '1450' },
  clutch: 'Double clutch',
  gears: { forward: 12, reverse: 12, type: 'Synchro shuttle' },
  pto: { speeds: '540 / 540E', rpm: 540, actuation: HAND_PTO },
  speed: { min: '1.7', max: '35.08', atRpm: 2200 },
  brakes: { service: 'Oil immersed disc brakes', actuation: MECHANICAL, parking: PAWL },
  hydraulics: { draftControl: 'Yes', linkage: 'CAT II', auxiliary: '1SA + 1DA', liftKg: [2500] },
  electrical: { battery: '12 V, 110 Ah', alternator: '12 V, 65 A', socket: SOCKET, dcv: 'Yes' },
  fuelTankL: 65,
  engineOilL: 12,
  trailerHitch: 'Optional (rotating type)',
  seat: 'Horizontally adjustable',
  fuelGauge: 'Yes',
  towHook: 'Yes',
  rops: 'Yes',
  rearWeight: 'Yes',
  drives: {
    '4wd': {
      weightKg: 2976,
      wheelbaseMm: 2235,
      lengthMm: 4020,
      widthMm: 2040,
      heightMm: 2670,
      clearanceMm: 420,
      steering: 'Power',
      tyres: { front: '12.4-24', rear: '18.4-30' },
      trackMm: { front: [1450, 1820], rear: [1450, 1900] },
      turningMm: { withBrakes: { l: 8042, r: 8051 } },
      steeringOilL: 2.75,
      hydraulicOilL: 45,
      frontWeight: CARRIER,
    },
  },
  look: { livery: 'blue', station: 'canopy', fender: 'round', weights: { count: 4, standard: false } },
};

const ACE_100: TractorModel = {
  id: 'ace100',
  slug: 'ace-100',
  name: 'ACE 100',
  short: '100',
  highlight: 'The strongest, with a closed cabin and HVAC',
  leaflet: 'DI 100-EXP/05/25',
  engine: { ...FOUR, model: 'A 100 TC', powerHp: 98, powerKw: 72, aspiration: 'Turbocharged with CAC', turbo: true, maxTorqueNm: 370, maxTorqueRpm: '1400 ±100', idle: '2450 ±50 high, 750 ±50 low' },
  clutch: 'Double clutch',
  gears: { forward: 12, reverse: 12, type: 'Synchromesh with synchro shuttle' },
  diffLock: 'Standard, foot operated',
  frontAxle: '4WD-MFD with limited slip, mechanical engagement',
  pto: { speeds: '540 / 540E, 540 / 1000 (optional)', rpm: 540, actuation: HAND_PTO, hp: 82.5 },
  speed: { min: '1.7', max: '35.08', atRpm: 2200 },
  brakes: { service: 'Oil immersed disc brakes', actuation: MECHANICAL, parking: 'Pawl and ratchet type' },
  hydraulics: { draftControl: 'Standard, top link sensing', linkage: 'CAT II', auxiliary: '2SA + 2DA (3500 kg)', liftKg: [3500], pumpLpm: 71.28, system: 'Open center' },
  electrical: { battery: '12 V, 110 Ah', alternator: '12 V, 65 A', socket: 'Standard, seven pin', dcv: '2DA, 4 remote valves' },
  fuelTankL: 100,
  engineOilL: 12,
  trailerHitch: 'Standard',
  seat: 'Horizontally adjustable',
  fuelGauge: 'Standard',
  towHook: 'Standard, built into the front weight',
  rearWeight: '2x35 kg (optional)',
  features: [
    'Deluxe cabin with excellent visibility',
    'HVAC',
    'Suspended pedals',
    'Tiltable steering column',
    'Front and rear window wiper',
    'Radio and music system',
    'PTO lever inside the cabin',
    'Easy hitch lever at the rear',
    'Top link assembly',
    'Neutral safety switch',
    'Beacon light',
    'Fixed front tyre fenders',
    'Optional: easy remote control valves for hydraulic (top link) operation',
  ],
  drives: {
    '4wd': {
      weightKg: 3150,
      wheelbaseMm: 2260,
      lengthMm: 4400,
      heightMm: 2800,
      clearanceMm: 420,
      steering: 'Power',
      tyres: { front: '12.4-24', rear: '18.4-30' },
      trackMm: { front: [1580], rear: [1555] },
      turningMm: { withBrakes: { l: 8680, r: 8630 }, withoutBrakes: { l: 9930, r: 9980 } },
      steeringOilL: 2.7,
      hydraulicOilL: 37,
      frontWeight: 'Front weight carrier and 8x31 kg',
    },
  },
  look: { livery: 'blue', station: 'cabin', fender: 'round', weights: { count: 8, standard: true } },
};

/** Printed on the covers. */
export const ACE_TAGLINE = 'Nothing beats an ACE';

const product = (id: TractorId, short: string, model: string, type: string, models: readonly TractorModel[]): TractorSpec => ({
  kind: 'tractor',
  id,
  name: `ACE ${model}`,
  model,
  short,
  type,
  title: `${type} tractors`,
  tagline: ACE_TAGLINE,
  models,
});

export const TRACTORS: Record<TractorId, TractorSpec> = {
  ace26: product('ace26', '32 HP', '26–32 HP', 'Compact', [VEER_3000, DI_305, DI_854]),
  ace50: product('ace50', '50 HP', '40–50 HP', 'Utility', [DI_350, DI_450, DI_550]),
  ace75: product('ace75', '75 HP', '60–75 HP', 'Mid-range', [DI_6565, ACE_6500, ACE_7575, DI_7500]),
  ace98: product('ace98', '98 HP', '88–98 HP', 'High power', [ACE_9000, ACE_100]),
};
export const TRACTOR_ORDER: readonly TractorId[] = ['ace26', 'ace50', 'ace75', 'ace98'];

/** The whole range, smallest first. */
export const ALL_TRACTORS: readonly TractorModel[] = TRACTOR_ORDER.flatMap((id) => TRACTORS[id].models);
export const tractorModel = (id: TractorModelId): TractorModel => ALL_TRACTORS.find((m) => m.id === id)!;
export const productOfModel = (id: TractorModelId): TractorId => TRACTOR_ORDER.find((p) => TRACTORS[p].models.some((m) => m.id === id))!;

export const DRIVE_LABEL: Record<DriveType, string> = { '2wd': '2WD', '4wd': '4WD' };
export const drivesOf = (m: TractorModel): DriveType[] => (['2wd', '4wd'] as const).filter((d) => m.drives[d]);
/** The wanted drive if the model has it, otherwise the one it comes with. */
export const driveFor = (m: TractorModel, wanted: DriveType): DriveType => (m.drives[wanted] ? wanted : drivesOf(m)[0]);
export const figuresOf = (m: TractorModel, drive: DriveType): DriveFigures => m.drives[driveFor(m, drive)]!;

const NB = ' ';
/** 6420 → "6.42 m": the millimetres of the leaflet, nothing rounded. */
export const metres = (mm: number): string => `${mm / 1000}${NB}m`;
export const span = (mm: readonly number[]): string => `${mm.map((v) => grouped(v)).join('–')}${NB}mm`;
export const gearsText = (m: TractorModel): string | undefined => m.gears && `${m.gears.forward}F + ${m.gears.reverse}R`;
export const liftText = (m: TractorModel): string | undefined => m.hydraulics.liftKg && `${m.hydraulics.liftKg.map(grouped).join(' / ')}${NB}kg`;
export const leftRight = (d: LeftRight | undefined): string | undefined =>
  d && (d.radiusM ? `${diameters(d)}${NB}m (radius ${d.radiusM.join(' / ')}${NB}m)` : `${d.l / 1000}${NB}m (L) / ${d.r / 1000}${NB}m (R)`);
/** Both diameters of a leaflet that names no side, smallest first: "5.88 / 6.4". */
export const diameters = (d: LeftRight): string => [...new Set([d.r, d.l])].map((mm) => mm / 1000).join(' / ');
export const speedText = (m: TractorModel): string | undefined => m.speed && `${m.speed.min} to ${m.speed.max}${NB}km/h`;
/** "2.40 to 28.71 km/h @ 1800 rpm (with 13.6x28 tyres)" */
export const speedNote = (m: TractorModel): string | undefined => m.speed && `${speedText(m)}${m.speed.atRpm ? ` @${NB}${m.speed.atRpm}${NB}rpm` : ''}${m.speed.note ? ` (${m.speed.note})` : ''}`;
export const reverseText = (m: TractorModel): string | undefined => m.speed?.reverse && `${m.speed.reverse.min} to ${m.speed.reverse.max}${NB}km/h`;
export const weightText = (f: DriveFigures): string => `${grouped(f.weightKg)}${NB}kg${f.weightNote ? ` (${f.weightNote})` : ''}`;
export const frontTyres = ({ tyres: t }: DriveFigures): string => `${t.front}${t.ply ? `, ${t.ply[0]}` : ''}`;
export const rearTyres = ({ tyres: t }: DriveFigures): string => `${t.rear}${t.ply ? `, ${t.ply[1]}` : ''}${t.rearOption ? ` (optional ${t.rearOption})` : ''}`;
export const cylindersText = (m: TractorModel): string => `${m.engine.cylinders} cylinders`;

// ─────────────────────────────────────────────────────────────────────────────
// Tyres: nominal size of the procedural wheels, derived from the size code
// ─────────────────────────────────────────────────────────────────────────────

export interface TyreRig {
  diameterM: number;
  widthM: number;
  /** Bead radius as a share of the tyre radius. */
  rimRatio: number;
}

const tyre = (diameterM: number, widthM: number, rimInch: number): TyreRig => ({ diameterM, widthM, rimRatio: (rimInch * 0.0254 * 1.03) / diameterM });
const TYRES: Record<string, TyreRig> = {
  '6.00-12': tyre(0.64, 0.16, 12),
  '8.3-20': tyre(0.9, 0.211, 20),
  '6.00-16': tyre(0.735, 0.165, 16),
  '7.50-16': tyre(0.81, 0.205, 16),
  '8.00-18': tyre(0.9, 0.215, 18),
  '9.5-24': tyre(1.05, 0.241, 24),
  '11.2-24': tyre(1.105, 0.284, 24),
  '12.4-24': tyre(1.16, 0.315, 24),
  '12.4-28': tyre(1.26, 0.315, 28),
  '13.6-28': tyre(1.31, 0.345, 28),
  '14.9-28': tyre(1.365, 0.378, 28),
  '16.9-28': tyre(1.43, 0.429, 28),
  '16.9-30': tyre(1.485, 0.429, 30),
  '18.4-30': tyre(1.55, 0.467, 30),
  '13.6-38': tyre(1.565, 0.345, 38),
};
export const tyreRig = (size: string): TyreRig => TYRES[size.replace('x', '-').replace('9.50', '9.5')];
