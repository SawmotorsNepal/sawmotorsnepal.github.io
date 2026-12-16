import { grouped, tidy } from '../lib/text';
import {
  boomHeights,
  boomReach,
  fmt,
  type BackhoeSpec,
  type CompactorModelSpec,
  type CompactorSpec,
  type CraneSpec,
  type DipperFigures,
  type DrumFigures,
  type DrumType,
  type FormaSpec,
} from './machines';

export interface CompareRow {
  group: string;
  label: string;
  /** Left out = the leaflet of that machine gives no figure. */
  crane?: (m: CraneSpec) => string;
  backhoe?: (m: BackhoeSpec) => string;
  compactor?: (m: CompactorSpec) => string;
}

export const NA = '—';

/** "4.25 / 5.00 m": standard dipper, then the extendible one at full length. */
const dippers = (m: BackhoeSpec, key: keyof DipperFigures) => `${m.dipper.standard[key].toFixed(2)} / ${m.dipper.extended[key].toFixed(2)} m`;

/** "254 / 312 kN": FSD 115, then FSD 124. */
const models = (m: CompactorSpec, f: (v: CompactorModelSpec) => number | string, unit = '') => `${Object.values(m.models).map(f).join(' / ')}${unit}`;
/** Three drum versions, one line per model: "FSD 115: 11,000 / 11,100 / 11,900 kg". */
const drums = (m: CompactorSpec, key: keyof DrumFigures, unit: string) =>
  Object.values(m.models)
    .map((v) => `${fmt.name(v.name)}: ${(Object.keys(m.drumNames) as DrumType[]).map((d) => grouped(v.drums[d][key])).join(' / ')}${unit}`)
    .join('\n');
const drumOrder = (m: CompactorSpec) => `(${Object.values(m.drumNames).join(' / ').toLowerCase()} drum)`;
/** High / low setting, one line per model. */
const settings = (m: CompactorSpec, key: keyof CompactorModelSpec['vibration']['high'], unit: string) =>
  Object.values(m.models)
    .map((v) => `${fmt.name(v.name)}: ${v.vibration.high[key]} / ${v.vibration.low[key]} ${unit}`)
    .join('\n');

/** How to read the rows that list several versions in one cell. */
export const GROUP_NOTES: Partial<Record<string, string>> = {
  Compaction: 'Drums in the order standard / drum drive / pad foot, vibration in the order high / low.',
};

/** Every cell is derived from `machines.ts`; "—" means the leaflet gives no figure. */
export const COMPARE_ROWS: CompareRow[] = [
  { group: 'Capacity', label: 'Lifting capacity', crane: (m) => `${m.capacityT} T` },
  {
    group: 'Capacity',
    label: 'Loader',
    backhoe: (m) => `${m.loader.bucketCapacityM3} m³ · ${fmt.kg(m.loader.payloadKg)} payload`,
  },
  {
    group: 'Capacity',
    label: 'Excavator bucket',
    backhoe: (m) => `${m.excavator.bucketCapacityM3} m³ standard (leaflet cover: ${m.excavator.bucketCapacityCoverM3} m³)`,
  },
  {
    group: 'Capacity',
    label: 'Operating weight',
    crane: (m) => fmt.kg(m.operatingWeightKg),
    backhoe: (m) => fmt.kg(m.operatingWeightKg),
    compactor: (m) => `${drums(m, 'operatingWeightKg', ' kg')}\n${drumOrder(m)}`,
  },
  {
    group: 'Compaction',
    label: 'Drum',
    compactor: ({ dimensions: d }) => `${fmt.mm(d.drumWidthMm)} wide, ${fmt.mm(d.drumDiameterMm)} diameter`,
  },
  {
    group: 'Compaction',
    label: 'Drum shell',
    compactor: (m) => models(m, (v) => v.drumShellMm, ' mm'),
  },
  {
    group: 'Compaction',
    label: 'Static linear load',
    compactor: (m) => drums(m, 'staticLinearLoadKgCm', ' kg/cm'),
  },
  {
    group: 'Compaction',
    label: 'Drum module',
    compactor: (m) => drums(m, 'drumModuleKg', ' kg'),
  },
  {
    group: 'Compaction',
    label: 'Tyre module',
    compactor: (m) => models(m, (v) => grouped(v.drums.std.tyreModuleKg), ' kg'),
  },
  {
    group: 'Compaction',
    label: 'Amplitude',
    compactor: (m) => settings(m, 'amplitudeMm', 'mm'),
  },
  {
    group: 'Compaction',
    label: 'Frequency',
    compactor: (m) => `${m.models.fsd115.vibration.high.frequencyHz} / ${m.models.fsd115.vibration.low.frequencyHz} Hz`,
  },
  {
    group: 'Compaction',
    label: 'Centrifugal force',
    compactor: (m) => settings(m, 'centrifugalKn', 'kN'),
  },
  {
    group: 'Compaction',
    label: 'Total applied force',
    compactor: (m) => settings(m, 'totalForceT', 'T'),
  },
  {
    group: 'Compaction',
    label: 'Pads (pad foot)',
    compactor: ({ pads: p }) => `${p.count} pads, ${p.heightMm} mm high, ${p.areaCm2} cm² each`,
  },
  {
    group: 'Engine',
    label: 'Engine',
    crane: (m) => `${m.engine.make} ${m.engine.model} (${m.engine.emission})`,
    backhoe: (m) => m.engines.map((e) => `${e.make} ${e.model} (${e.emission})`).join(' / '),
    compactor: (m) => `${m.engine.make} ${m.engine.model} (${m.engine.emission})`,
  },
  {
    group: 'Engine',
    label: 'Power',
    crane: (m) => fmt.power(m.engine),
    backhoe: (m) => m.engines.map((e) => fmt.power(e, 'rpm')).join(' / '),
    compactor: (m) => fmt.power(m.engine, 'rpm'),
  },
  {
    group: 'Engine',
    label: 'Cooling',
    crane: (m) => `${m.engine.cooling}, ${m.engine.cylinders}-cylinder`,
    backhoe: (m) => `${m.engines[0].cooling}, ${m.engines[0].cylinders}-cylinder`,
    compactor: (m) => `${m.engine.cooling}, ${m.engine.cylinders}-cylinder`,
  },
  {
    group: 'Engine',
    label: 'Max torque',
    backhoe: (m) => m.engines.map((e) => `${e.maxTorqueNm} Nm`).join(' / ') + ` @ ${m.engines[0].maxTorqueRpm} rpm`,
  },
  {
    group: 'Drivetrain',
    label: 'Drive',
    crane: (m) => m.drive,
    backhoe: (m) => m.drive,
    compactor: (m) => `${m.drive}. ${m.propulsion.axle}`,
  },
  {
    group: 'Drivetrain',
    label: 'Transmission',
    crane: (m) => `${m.transmission.forwardSpeeds} F / ${m.transmission.reverseSpeeds} R synchromesh · Hi/Low · 2WD/4WD`,
    backhoe: (m) => `${m.transmission.forwardSpeeds} F / ${m.transmission.reverseSpeeds} R synchro shuttle (Carraro) · torque converter`,
  },
  {
    group: 'Drivetrain',
    label: 'Steering',
    crane: (m) => `Articulated, ${m.steering.articulationDeg}° either side`,
    backhoe: (m) => m.steering.description,
    compactor: (m) => `${m.steering.description}, articulated ${m.steering.articulationDeg}° either side, oscillating ${m.steering.oscillationDeg}° either side`,
  },
  {
    group: 'Drivetrain',
    label: 'Turning radius',
    crane: (m) => `${m.steering.turningRadiusM} m`,
    backhoe: (m) => `${m.steering.turningRadiusWithoutBrakeM} m (${m.steering.turningRadiusWithBrakeM} m with brake)`,
    compactor: (m) => `${m.steering.turningRadiusMm.map(grouped).join(' / ')} mm`,
  },
  {
    group: 'Drivetrain',
    label: 'Top speed',
    crane: (m) => `${m.performance.topSpeedKmh} km/h`,
    backhoe: (m) => `${m.maxSpeedKmh} km/h`,
    compactor: (m) => m.propulsion.speed,
  },
  {
    group: 'Drivetrain',
    label: 'Gradeability',
    crane: (m) => `${m.performance.gradeabilityPct}% (${m.performance.gradeabilityNote})`,
    compactor: (m) => `${drums(m, 'gradeabilityPct', '%')}\n${drumOrder(m)}`,
  },
  {
    group: 'Drivetrain',
    label: 'Brakes',
    crane: (m) => `${m.brakes.service}. ${m.brakes.parking}`,
    backhoe: (m) => `${m.brakes.service}. ${m.brakes.parking}`,
    compactor: (m) => `${m.brakes.service}. ${m.brakes.parking}`,
  },
  {
    group: 'Dimensions',
    label: 'Wheelbase',
    crane: (m) => fmt.mm(m.dimensions.wheelbaseMm),
    backhoe: (m) => fmt.mm(m.dimensions.wheelbaseM * 1000),
    compactor: (m) => `${fmt.mm(m.dimensions.wheelbaseMm)} drum to axle`,
  },
  {
    group: 'Dimensions',
    label: 'Track',
    crane: (m) => fmt.mm(m.dimensions.wheelTrackMm),
    backhoe: (m) => `${fmt.mm(m.dimensions.trackFrontM * 1000)} F · ${fmt.mm(m.dimensions.trackRearM * 1000)} R`,
  },
  {
    group: 'Dimensions',
    label: 'Width',
    crane: (m) => `${m.dimensions.overallWidthM} m`,
    backhoe: (m) => `${fmt.mm(m.dimensions.rearWidthMm)} · ${m.dimensions.widthOverBucketM.toFixed(2)} m over bucket`,
    compactor: (m) => `${fmt.mm(m.dimensions.overallWidthMm)} (${m.dimensions.sideOverhangMm} mm frame beside the drum)`,
  },
  {
    group: 'Dimensions',
    label: 'Ground clearance',
    crane: (m) => (m.dimensions.groundClearanceMm ? fmt.mm(m.dimensions.groundClearanceMm) : NA),
    backhoe: (m) => `${fmt.mm(m.dimensions.groundClearanceM * 1000)} · ${fmt.mm(m.dimensions.slewGroundClearanceM * 1000)} under the slew`,
    compactor: (m) => fmt.mm(m.dimensions.groundClearanceMm),
  },
  {
    group: 'Dimensions',
    label: 'Length & height',
    backhoe: (m) => `${m.dimensions.overallLengthM} m long · ${m.dimensions.overallHeightM} m high · ${m.dimensions.cabHeightM} m to top of cab`,
    compactor: (m) => `${models(m, (v) => grouped(v.lengthMm), ' mm')} long · ${fmt.mm(m.dimensions.heightOverCanopyMm)} over the canopy · ${fmt.mm(m.dimensions.heightMm)} without`,
  },
  {
    group: 'Dimensions',
    label: 'Tyres',
    crane: (m) => m.tyres.map((t) => `${t.size}${t.count ? ` (${t.count})` : ''}`).join(' · '),
    backhoe: (m) => m.tyres.map((t) => t.size).join(' · '),
    compactor: (m) => m.tyres.map((t) => t.size).join(' · '),
  },
  {
    group: 'Working range',
    label: 'Max height',
    crane: boomHeights,
    backhoe: (m) =>
      `${dippers(m, 'maxWorkingHeightM')} working`,
  },
  {
    group: 'Working range',
    label: 'Max reach',
    crane: boomReach,
    backhoe: (m) =>
      `${dippers(m, 'reachGroundToSlewCentreM')} to slew centre · ${dippers(m, 'sideReachToCentreLineM')} to the side`,
  },
  {
    group: 'Working range',
    label: 'Dig depth',
    backhoe: (m) => `${dippers(m, 'maxDigDepthM')} (standard / extendible dipper at full length)`,
  },
  {
    group: 'Working range',
    label: 'Backhoe',
    backhoe: (m) =>
      `${dippers(m, 'maxLoadOverHeightM')} load-over · ${m.dipper.standard.bucketRotationDeg}° / ${m.dipper.extended.bucketRotationDeg}° bucket rotation · ${fmt.m(m.excavator.kingPostTravelM, 2)} king post travel`,
  },
  {
    group: 'Working range',
    label: 'Loader height',
    backhoe: (m) =>
      `${fmt.m(m.loader.dumpHeightAt40DegM, 2)} dump at 40° · ${fmt.m(m.loader.loadOverHeightM, 2)} load-over · ${fmt.m(m.loader.bucketPinHeightM, 2)} bucket pin · ${fmt.m(m.loader.fullOperatingHeightM, 2)} full operating`,
  },
  {
    group: 'Working range',
    label: 'Loader reach',
    backhoe: (m) =>
      `${fmt.m(m.loader.reachAtGroundM, 2)} at ground · ${fmt.m(m.loader.maxReachAtFullHeightM, 2)} max at full height · ${fmt.m(m.loader.reachAtFullHeightDumpedM, 2)} dumped (40°) · digs ${fmt.m(m.loader.digDepthBelowGroundM, 2)} below ground`,
  },
  {
    group: 'Working range',
    label: 'Digging forces',
    backhoe: (m) => `${fmt.kgf(m.loader.breakoutForceKgf)} loader breakout · ${fmt.kgf(m.excavator.dipperTearoutKgf)} dipper tearout (standard)`,
  },
  {
    group: 'Working range',
    label: 'Loader bucket angles',
    backhoe: (m) => `${m.loader.rollbackAtGroundDeg}° rollback at ground · ${m.loader.dumpAngleDeg}° dump`,
  },
  {
    group: 'Working range',
    label: 'Boom luffing',
    crane: (m) => `${m.boom.luffMinDeg}° to +${m.boom.luffMaxDeg}°`,
  },
  {
    group: 'Working range',
    label: 'Hoist',
    crane: (m) =>
      `${m.hoist.lineSpeedMpm} m/min · ${m.hoist.ropeFalls} Ø${m.hoist.ropeDiaMm} mm${m.hoist.linePullT ? ` · ${m.hoist.linePullT} T line pull` : ''}`,
  },
  {
    group: 'Hydraulics',
    label: 'Hydraulics',
    crane: (m) => `${m.hydraulics.pump} · ${m.hydraulics.controlValve}`,
    backhoe: (m) => `${m.hydraulics.mainPumpFlowLpm.join(' / ')} lpm · ${m.hydraulics.reliefPressureBar} bar relief`,
    compactor: (m) => `Travel and vibration: ${m.propulsion.travel.toLowerCase()} each. Steering: ${m.propulsion.steering.toLowerCase()}`,
  },
  {
    group: 'Hydraulics',
    label: 'Refill capacities',
    backhoe: ({ refill: r }) =>
      `Hydraulic tank ${r.hydraulicTankL} L · fuel tank ${r.fuelTankL} L · engine oil ${r.engineOilL} L · transmission & torque converter ${r.transmissionAndTorqueConverterL} L · rear axle planetary gearbox ${r.rearAxlePlanetaryL} L · differential housing ${r.differentialHousingL} L`,
    compactor: ({ refill: r }) => `Hydraulic tank ${r.hydraulicTankL} L · fuel tank ${r.fuelTankL} L · sump ${r.sumpL} L · AdBlue ${r.adBlueL} L · coolant ${r.coolantL} L`,
  },
  {
    group: 'Other',
    label: 'Electrical',
    crane: (m) => m.electrical,
    backhoe: (m) => m.electrical,
    compactor: (m) => m.electrical,
  },
  {
    group: 'Other',
    label: 'Operator station',
    crane: () => 'ROPS fully enclosed wide-view',
    backhoe: (m) => `${m.cabinProtection} fully enclosed wide-view`,
    compactor: (m) => m.station.join(' · '),
  },
  {
    group: 'Equipment',
    label: 'Safety',
    crane: (m) => m.safety.join(' · '),
  },
  {
    group: 'Equipment',
    label: 'Standard',
    crane: (m) => m.standardEquipment.join(' · '),
    compactor: (m) => [`${m.vibrationPads} vibration pads`, ...m.structure, `Instrument cluster: ${m.cluster.join(', ').toLowerCase()}`].join(' · '),
  },
  {
    group: 'Equipment',
    label: 'Optional',
    crane: (m) => m.optionalEquipment.join(' · '),
    backhoe: (m) => m.optionalEquipment.join(' · '),
    compactor: (m) => m.optionalEquipment.join(' · '),
  },
];

export const cell = (row: CompareRow, m: FormaSpec): string => tidy(rawCell(row, m));

function rawCell(row: CompareRow, m: FormaSpec): string {
  switch (m.kind) {
    case 'crane':
      return row.crane?.(m) ?? NA;
    case 'backhoe':
      return row.backhoe?.(m) ?? NA;
    case 'compactor':
      return row.compactor?.(m) ?? NA;
  }
}
