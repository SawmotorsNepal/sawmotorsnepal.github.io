import type { ChapterIndex } from '../store/useExperienceStore';
import { grouped, tidy } from '../lib/text';
import { hasAts, SCENES, type EngineScene, type Scene } from './engineScenes';
import { boomHeights, compactorVersions, fmt, INSTRUMENT_CLUSTER_ITEMS, type BackhoeSpec, type CompactorSpec, type CraneSpec, type MachineKind, type MachineSpec } from './machines';
import { tractorChapters } from './tractorChapters';
import type { DriveType, TractorModel } from './tractors';

export type ChapterExtra = EngineScene | 'boomVariant' | 'dipper' | 'compaction' | 'attachments' | 'tractorModel' | 'tractorWork' | 'tractorDrive';

export interface ChapterContent {
  index: ChapterIndex;
  /** Chapter-coordinate range in which this panel is on screen. */
  window: readonly [from: number, to: number];
  /** Scene of Chapter 2 that this panel tells. */
  scene?: Scene;
  kicker: string;
  title: string;
  /** One line set between the title and the body (the brand tagline in Chapter 1). */
  lead?: string;
  body: string;
  stats: { label: string; value: string }[];
  side: 'left' | 'right';
  extra?: ChapterExtra;
}

const CHAPTER_NAMES: Record<ChapterIndex, string> = {
  1: 'Arrival',
  2: 'Power & Fluids',
  3: 'Reach',
  4: 'Drivetrain',
  5: 'Cabin & Tools',
  6: 'Compare & Export',
};
const OWN_NAMES: Partial<Record<MachineKind, Partial<Record<ChapterIndex, string>>>> = {
  compactor: { 3: 'Compaction', 5: 'Station & Drums' },
  tractor: { 3: 'Lift & PTO', 5: 'Station', 6: 'Range & Contact' },
};
/** Short chapter name for the rail. The compactor does not reach, it compacts; a tractor lifts. */
export const chapterName = (kind: MachineKind, n: ChapterIndex): string => OWN_NAMES[kind]?.[n] ?? CHAPTER_NAMES[n];

const ENGINE_KICKERS: Record<EngineScene, string> = {
  power: 'Engine at Work',
  coolant: 'Engine Cooling & Coolant Flow',
  exhaust: 'Air & Exhaust Flow',
};
const CYCLE_STORY = 'Each cylinder draws in air, compresses it, burns fuel and pushes out the gas. One of the four is always on its power stroke.';
const COOLING_STORY =
  'Coolant picks up heat around the cylinders and gives it up in the radiator. While the engine is cold, the thermostat keeps it in a short bypass loop. Scroll to warm it up.';

/** Panel fields shared by the three engine scenes. */
const enginePanel = (scene: EngineScene) => ({
  index: 2 as const,
  window: SCENES[scene].window,
  scene,
  kicker: ENGINE_KICKERS[scene],
  side: 'left' as const,
  extra: scene,
});

export const CHAPTER_KICKERS: Record<ChapterIndex, string> = {
  1: 'Arrival, Silhouette & Scale',
  2: 'Hydraulic Power & Fluid Flow',
  3: 'Reach, Luffing & Working Envelope',
  4: '4x4 Drivetrain, Articulation & Stability',
  5: 'ROPS Cabin, Safety & Optional Attachments',
  6: 'Spec Comparison & Global Export',
};

/** Chapter copy is GENERATED from the spec so no figure is ever typed twice. */
export function getChapterContent(m: MachineSpec, tractor: TractorModel, drive: DriveType): ChapterContent[] {
  return (m.kind === 'tractor' ? tractorChapters(tractor, drive) : chaptersOf(m)).map((c) => ({
    ...c,
    title: tidy(c.title),
    body: tidy(c.body),
    stats: c.stats.map((s) => ({ label: tidy(s.label), value: tidy(s.value) })),
  }));
}

function chaptersOf(m: Exclude<MachineSpec, { kind: 'tractor' }>): ChapterContent[] {
  switch (m.kind) {
    case 'crane':
      return craneChapters(m);
    case 'backhoe':
      return backhoeChapters(m);
    case 'compactor':
      return compactorChapters(m);
  }
}

function craneChapters(m: CraneSpec): ChapterContent[] {
  const e = m.engine;
  // FC-21 says "Drive axle mounted …", FC-15 just "Mounted …".
  const rearAxle = m.axles.rear.toLowerCase().replace(/^(?!drive axle)/, 'axle ');
  const turning = `${m.steering.turningRadiusM} m (${m.steering.turningRadiusNote})`;
  return [
    {
      index: 1,
      window: [-0.02, 0.95], // fully there at the exact start of the chapter
      kicker: CHAPTER_KICKERS[1],
      title: m.name,
      lead: m.tagline,
      body: `${m.title}. It lifts, carries and steers on an articulated chassis that turns ${m.steering.articulationDeg}° to either side.`,
      stats: [
        { label: 'Lifting capacity', value: `${m.capacityT} Tonnes` },
        { label: 'Operating weight', value: fmt.kg(m.operatingWeightKg) },
        { label: 'Drive', value: m.drive },
        { label: 'Wheelbase / track', value: `${fmt.mm(m.dimensions.wheelbaseMm)} / ${fmt.mm(m.dimensions.wheelTrackMm)}` },
        ...(m.dimensions.groundClearanceMm
          ? [{ label: 'Ground clearance', value: fmt.mm(m.dimensions.groundClearanceMm) }]
          : []),
        {
          label: 'Engine',
          value: `${e.make} ${e.model} · ${fmt.power(e)}`,
        },
      ],
      side: 'left',
    },
    {
      index: 2,
      window: SCENES.hydraulics.window,
      scene: 'hydraulics',
      kicker: CHAPTER_KICKERS[2],
      title: 'Pressure you can see',
      body: `Follow the pulses from the pump through the control valve. Oil reaches the lift cylinders as the boom rises, the extension cylinder as it telescopes and the steering cylinders as the chassis turns.`,
      stats: [
        { label: 'Main pump', value: m.hydraulics.pump },
        { label: 'Control valve', value: m.hydraulics.controlValve },
        { label: 'Filtration', value: m.hydraulics.filtration },
        ...m.hydraulics.cylinders.map((c, i) => ({ label: i === 0 ? 'Cylinders' : '', value: c })),
      ],
      side: 'left',
    },
    {
      ...enginePanel('power'),
      title: `${e.powerHp}\u00a0HP at work`,
      body: `${CYCLE_STORY} Scroll to run the engine up to ${e.ratedRpm} RPM.`,
      stats: [
        { label: 'Engine', value: `${e.make} ${e.model} (${e.emission})` },
        { label: 'Rated power', value: fmt.power(e) },
        ...(m.optionalEngines.length ? [{ label: 'Optional', value: m.optionalEngines.join(' · ') }] : []),
        { label: 'Clutch', value: m.transmission.clutch },
        { label: 'Transmission', value: `${m.transmission.description}, ${m.transmission.forwardSpeeds} forward & ${m.transmission.reverseSpeeds} reverse` },
      ],
    },
    {
      ...enginePanel('coolant'),
      title: 'Follow the coolant',
      body: COOLING_STORY,
      stats: [
        { label: 'Cooling', value: `${e.cooling}, ${e.cylinders}-cylinder, turbocharged` },
        { label: 'In the cab', value: 'Coolant temperature on the digital cluster' },
      ],
    },
    {
      ...enginePanel('exhaust'),
      title: 'From cylinder to stack',
      body: `Burnt gas still carries energy. It spins the turbocharger, which presses more fresh air into the cylinders, then passes the ${hasAts(m) ? 'After Treatment System' : 'silencer'} and leaves through the stack.`,
      stats: [
        { label: 'Emission', value: e.emission },
        { label: 'After-treatment', value: hasAts(m) ? 'After Treatment System (ATS) for emission control' : 'ATS comes with the optional 101 HP engine' },
        { label: 'Engine control', value: 'Electronic Control Unit (ECU), CRDi injection' },
        { label: 'Optional', value: m.optionalEquipment.filter((o) => /spark/i.test(o)).join(' · ') },
      ],
    },
    {
      index: 3,
      window: [2, 2.95],
      kicker: CHAPTER_KICKERS[3],
      title: `Luff ${m.boom.luffMinDeg}° to +${m.boom.luffMaxDeg}°`,
      body: `Scroll to raise and extend the boom. The arc marks its working envelope. The live SWL uses the next radius out on the published load chart, never an estimate in between.`,
      stats: [
        { label: 'Boom luffing', value: `${m.boom.luffMinDeg}° to +${m.boom.luffMaxDeg}°` },
        { label: 'Boom height', value: boomHeights(m) },
        { label: 'Hoist', value: `${m.hoist.ropeFalls} of ${m.hoist.ropeDiaMm} mm rope · ${m.hoist.lineSpeedMpm} m/min` },
        ...(m.hoist.linePullT ? [{ label: 'Winch line pull', value: `${m.hoist.linePullT} Tonnes` }] : []),
        { label: 'Fly jib / manual ext.', value: `${fmt.t(m.chartLimits.flyJibMaxT)} / ${fmt.t(m.chartLimits.manualExtensionMaxT)} max` },
      ],
      side: 'left',
      extra: 'boomVariant',
    },
    {
      index: 4,
      window: [3, 3.95],
      kicker: CHAPTER_KICKERS[4],
      title: `Steers ${m.steering.articulationDeg}° either side`,
      body: `${m.steering.description}. Front axle ${m.axles.front.toLowerCase()}; rear ${rearAxle}. Front outriggers add safety during high lifts.`,
      stats: [
        { label: 'Articulation', value: `${m.steering.articulationDeg}° on either side` },
        { label: 'Turning radius', value: turning },
        {
          label: 'Transmission',
          value: `${m.transmission.forwardSpeeds} F / ${m.transmission.reverseSpeeds} R ${m.transmission.description.toLowerCase()}`,
        },
        { label: 'Auxiliary gearbox', value: 'Hi/Low & 2WD/4WD selector' },
        { label: 'Brakes', value: m.brakes.service },
        {
          label: 'Speed / grade',
          value: `${m.performance.topSpeedKmh} km/h top · ${m.performance.creepSpeedKmh} km/h creep · ${m.performance.gradeabilityPct}% (${m.performance.gradeabilityNote})`,
        },
      ],
      side: 'left',
    },
    {
      index: 5,
      window: [4, 4.6],
      kicker: CHAPTER_KICKERS[5],
      title: 'Wide-view ROPS cabin',
      body: `Fully enclosed and front-mounted, with a digital instrument cluster. Fit the attachments below and see them on the crane.`,
      stats: [
        { label: 'Cluster', value: INSTRUMENT_CLUSTER_ITEMS.join(' · ') },
        { label: 'Safety', value: m.safety.join(' · ') },
        { label: 'Standard', value: m.standardEquipment.filter((s) => !/cabin$|cluster/i.test(s)).join(' · ') },
        { label: 'Electrical', value: m.electrical },
      ],
      side: 'left',
      extra: 'attachments',
    },
  ];
}

function backhoeChapters(m: BackhoeSpec): ChapterContent[] {
  const [perkins, kirloskar] = m.engines;
  const std = m.dipper.standard;
  const x = m.dipper.extended;
  /** "4.25 m · 5.00 m extended": the standard dipper, then the option at full length. */
  const both = (key: 'maxDigDepthM' | 'maxWorkingHeightM') => `${fmt.m(std[key], 2)} · ${fmt.m(x[key], 2)} extended`;
  return [
    {
      index: 1,
      window: [-0.02, 0.95], // fully there at the exact start of the chapter
      kicker: CHAPTER_KICKERS[1],
      title: fmt.name(m.name),
      lead: m.tagline,
      body: `${m.title}. A ${m.loader.bucketCapacityM3} m³ loader bucket works at the front; behind the cab, the backhoe digs ${fmt.m(std.maxDigDepthM, 2)} deep, or ${fmt.m(x.maxDigDepthM, 2)} with the optional extendible dipper.`,
      stats: [
        { label: 'Operating weight', value: fmt.kg(m.operatingWeightKg) },
        { label: 'Max speed', value: `${m.maxSpeedKmh} km/h` },
        { label: `${perkins.variant}`, value: `${perkins.make} ${perkins.model} · ${fmt.power(perkins, 'rpm')} · ${perkins.maxTorqueNm} Nm` },
        {
          label: `${kirloskar.variant}`,
          value: `${kirloskar.make} ${kirloskar.model} · ${fmt.power(kirloskar, 'rpm')} · ${kirloskar.maxTorqueNm} Nm`,
        },
        { label: 'Ground clearance', value: `${m.dimensions.groundClearanceM} m` },
        { label: 'Length × height', value: `${m.dimensions.overallLengthM} m × ${m.dimensions.overallHeightM} m` },
      ],
      side: 'left',
    },
    {
      index: 2,
      window: SCENES.hydraulics.window,
      scene: 'hydraulics',
      kicker: CHAPTER_KICKERS[2],
      title: `${m.hydraulics.reliefPressureBar} bar of control`,
      body: `Main pump flow of ${m.hydraulics.mainPumpFlowLpm.join(' / ')} lpm drives the loader, boom, dipper, bucket, slew and stabilizer circuits. Each one lights up as it takes pressure.`,
      stats: [
        { label: 'Main pump flow', value: `${m.hydraulics.mainPumpFlowLpm.join(' / ')} lpm` },
        { label: 'Relief pressure', value: `${m.hydraulics.reliefPressureBar} bar` },
        { label: 'Hydraulic tank', value: `${m.refill.hydraulicTankL} L` },
        { label: 'Fuel tank', value: `${m.refill.fuelTankL} L` },
        { label: 'Loader breakout', value: `${fmt.kgf(m.loader.breakoutForceKgf)} at the arm` },
        { label: 'Dipper tearout', value: `${fmt.kgf(m.excavator.dipperTearoutKgf)}, standard dipper` },
      ],
      side: 'left',
    },
    {
      ...enginePanel('power'),
      title: `${perkins.powerHp} or ${kirloskar.powerHp}\u00a0HP at work`,
      body: `${CYCLE_STORY} Scroll to run the engine up to ${perkins.ratedRpm} rpm.`,
      stats: [
        { label: `${perkins.variant}`, value: `${perkins.make} ${perkins.model} · ${fmt.power(perkins, 'rpm')}` },
        { label: 'Max torque', value: `${perkins.maxTorqueNm} Nm @ ${perkins.maxTorqueRpm} rpm` },
        { label: `${kirloskar.variant}`, value: `${kirloskar.make} ${kirloskar.model} · ${fmt.power(kirloskar, 'rpm')}` },
        { label: 'Max torque', value: `${kirloskar.maxTorqueNm} Nm @ ${kirloskar.maxTorqueRpm} rpm` },
        { label: 'Transmission', value: `Torque converter, ${m.transmission.forwardSpeeds} forward & ${m.transmission.reverseSpeeds} reverse (Carraro)` },
        { label: 'Engine oil', value: `${m.refill.engineOilL} L` },
      ],
    },
    {
      ...enginePanel('coolant'),
      title: 'Follow the coolant',
      body: `Both engines are water-cooled. ${COOLING_STORY}`,
      stats: [{ label: 'Cooling', value: `${perkins.cooling}, ${perkins.cylinders}-cylinder, turbocharged` }],
    },
    {
      ...enginePanel('exhaust'),
      title: 'From cylinder to stack',
      body: 'Burnt gas still carries energy. It spins the turbocharger, which presses more fresh air into the cylinders, then passes the silencer and leaves through the stack ahead of the cab.',
      stats: m.engines.map((en) => ({ label: en.variant ?? en.make, value: `${en.make} ${en.model} · ${en.emission}` })),
    },
    {
      index: 3,
      window: [2, 2.95],
      kicker: CHAPTER_KICKERS[3],
      title: 'Load, dig, swing, dump',
      body: `The loader lifts to its ${m.loader.bucketPinHeightM} m bucket-pin height and dumps at ${m.loader.dumpAngleDeg}°. Then the backhoe runs a dig cycle through each published figure. Switch from the standard dipper to the extendible one to compare.`,
      stats: [
        { label: 'Loader bucket', value: `${m.loader.bucketCapacityM3} m³ · ${fmt.kg(m.loader.payloadKg)} payload` },
        { label: 'Dump height @ 40°', value: `${m.loader.dumpHeightAt40DegM} m` },
        { label: 'Excavator bucket', value: `${m.excavator.bucketCapacityM3} m³ standard` },
        { label: 'Max dig depth', value: both('maxDigDepthM') },
        { label: 'Max working height', value: both('maxWorkingHeightM') },
      ],
      side: 'left',
      extra: 'dipper',
    },
    {
      index: 4,
      window: [3, 3.95],
      kicker: CHAPTER_KICKERS[4],
      title: 'Front 4WD steer, Carraro rear',
      body: `The front axle drives, steers and pivots in the middle. With the stabilizers down, the king post slides ${fmt.m(m.excavator.kingPostTravelM, 2)} along the rear frame, so the arm can dig right beside a wall.`,
      stats: [
        { label: 'Front axle', value: m.axles.front },
        { label: 'Rear axle', value: m.axles.rear },
        { label: 'Transmission', value: `${m.transmission.description}, ${m.transmission.forwardSpeeds} forward & ${m.transmission.reverseSpeeds} reverse` },
        { label: 'Shuttle', value: m.transmission.shuttle },
        { label: 'Steering', value: m.steering.description },
        { label: 'King post travel', value: fmt.m(m.excavator.kingPostTravelM, 2) },
        {
          label: 'Turning radius',
          value: `${m.steering.turningRadiusWithoutBrakeM} m · ${m.steering.turningRadiusWithBrakeM} m with brake`,
        },
        { label: 'Brakes', value: m.brakes.service },
        { label: 'Parking brake', value: m.brakes.parking },
        { label: 'Track F / R', value: `${m.dimensions.trackFrontM} m / ${m.dimensions.trackRearM} m` },
        {
          label: 'Oil fills',
          value: `Transmission & torque converter ${m.refill.transmissionAndTorqueConverterL} L · rear axle planetary gearbox ${m.refill.rearAxlePlanetaryL} L · differential housing ${m.refill.differentialHousingL} L`,
        },
      ],
      side: 'left',
    },
    {
      index: 5,
      window: [4, 4.6],
      kicker: CHAPTER_KICKERS[5],
      title: `Wide-view ${m.cabinProtection} cabin`,
      body: `${m.cabin}. Fit the optional equipment below and see it on the machine.`,
      stats: [
        { label: 'Cab height', value: `${m.dimensions.cabHeightM} m` },
        { label: 'Electrical', value: m.electrical },
        { label: 'Tyres F / R', value: `${m.tyres[0].size} / ${m.tyres[1].size}` },
      ],
      side: 'left',
      extra: 'attachments',
    },
  ];
}

function compactorChapters(m: CompactorSpec): ChapterContent[] {
  const e = m.engine;
  const D = m.dimensions;
  const [small, large] = Object.values(m.models);
  /** One figure per model: "254 / 312 kN". */
  const pair = (f: (v: typeof small) => number | string, unit: string) => `${f(small)} / ${f(large)} ${unit}`;
  /** One figure per model, named: "25 mm (FSD 115) · 32 mm (FSD 124)". */
  const named = (f: (v: typeof small) => string) => `${f(small)} (${fmt.name(small.name)}) · ${f(large)} (${fmt.name(large.name)})`;
  const loads = compactorVersions(m).map((v) => v.figures.staticLinearLoadKgCm);
  return [
    {
      index: 1,
      window: [-0.02, 0.95], // fully there at the exact start of the chapter
      kicker: CHAPTER_KICKERS[1],
      title: fmt.name(m.name),
      lead: m.tagline,
      body: `${m.title}. The steel drum carries more than half of the weight and shakes at two settings, so it compacts thick and thin layers.`,
      stats: [
        { label: 'Operating weight', value: pair((v) => v.drums.std.operatingWeightKg / 1000, 'T') },
        { label: 'Centrifugal force', value: pair((v) => v.vibration.high.centrifugalKn, 'kN') },
        { label: 'Static linear load', value: `${Math.min(...loads)} to ${Math.max(...loads)} kg/cm` },
        { label: 'Drum', value: `${fmt.mm(D.drumWidthMm)} wide, ${fmt.mm(D.drumDiameterMm)} diameter` },
        { label: 'Engine', value: `${e.make} ${e.model} · ${fmt.power(e)}` },
        { label: 'Ground clearance', value: fmt.mm(D.groundClearanceMm) },
        { label: 'Length', value: named((v) => fmt.mm(v.lengthMm)) },
      ],
      side: 'left',
    },
    {
      index: 2,
      window: SCENES.hydraulics.window,
      scene: 'hydraulics',
      kicker: CHAPTER_KICKERS[2],
      title: 'Three pumps, three jobs',
      body: 'One pump drives the machine forward, one spins the shaft inside the drum and one steers. Travel and vibration run in closed loops at high pressure. Each circuit lights up as it works.',
      stats: [
        { label: 'Travel', value: m.propulsion.travel },
        { label: 'Vibration', value: m.propulsion.vibration },
        { label: 'Steering', value: m.propulsion.steering },
        { label: 'Hydraulic tank', value: `${m.refill.hydraulicTankL} L` },
      ],
      side: 'left',
    },
    {
      ...enginePanel('power'),
      title: `${e.powerHp}\u00a0HP at work`,
      body: `${CYCLE_STORY} Scroll to run the engine up to ${e.ratedRpm} RPM.`,
      stats: [
        { label: 'Engine', value: `${e.make} ${e.model} (${e.emission})` },
        { label: 'Rated power', value: fmt.power(e) },
        { label: 'Drive', value: m.drive },
        { label: 'Fuel tank', value: `${m.refill.fuelTankL} L` },
        { label: 'Engine oil', value: `${m.refill.sumpL} L sump` },
      ],
    },
    {
      ...enginePanel('coolant'),
      title: 'Follow the coolant',
      body: COOLING_STORY,
      stats: [
        { label: 'Cooling', value: `${e.cooling}, ${e.cylinders}-cylinder, turbocharged` },
        { label: 'Coolant', value: `${m.refill.coolantL} L` },
        { label: 'On the console', value: 'Water temperature on the instrument cluster' },
      ],
    },
    {
      ...enginePanel('exhaust'),
      title: 'From cylinder to stack',
      body: 'Burnt gas still carries energy. It spins the turbocharger, which presses more fresh air into the cylinders. AdBlue then cleans the gas before it leaves through the stack.',
      stats: [
        { label: 'Emission', value: e.emission },
        { label: 'AdBlue tank', value: `${m.refill.adBlueL} L` },
      ],
    },
    {
      index: 3,
      window: [2, 2.95],
      kicker: 'Vibration, Force & Compaction',
      title: 'Weight, then vibration',
      body: `A shaft with off-centre weights spins inside the drum and shakes it against the soil. Scroll from a static pass to low, then high amplitude. ${m.vibrationPads} rubber pads keep the vibration away from the operator.`,
      stats: [
        { label: 'Drum shell', value: named((v) => `${v.drumShellMm} mm`) },
        { label: 'Vibration pads', value: `${m.vibrationPads} on the drum` },
      ],
      side: 'left',
      extra: 'compaction',
    },
    {
      index: 4,
      window: [3, 3.95],
      kicker: 'Hydrostatic Drive, Articulation & Stability',
      title: `Bends ${m.steering.articulationDeg}° in the middle`,
      body: `${m.steering.description} turns the two halves ${m.steering.articulationDeg}° to either side. The drum half also tips ${m.steering.oscillationDeg}° each way, so the drum stays flat on uneven ground.`,
      stats: [
        { label: 'Articulation', value: `${m.steering.articulationDeg}° on either side` },
        { label: 'Oscillation', value: `${m.steering.oscillationDeg}° on either side` },
        { label: 'Turning radius', value: m.steering.turningRadiusMm.map(grouped).join(' / ') + ' mm' },
        { label: 'Rear axle', value: m.propulsion.axle },
        { label: 'Travel speed', value: `${m.propulsion.speed}, two speed ranges` },
        { label: 'Gradeability', value: named((v) => `${v.drums.std.gradeabilityPct}%, or ${v.drums.dd.gradeabilityPct}% with a driven drum`) },
        { label: 'Service brake', value: m.brakes.service },
        { label: 'Parking brake', value: m.brakes.parking },
        { label: 'Tyres', value: m.tyres[0].size },
      ],
      side: 'left',
    },
    {
      index: 5,
      window: [4, 4.6],
      kicker: 'Operator Station & Optional Drums',
      title: 'A calm seat above the drum',
      body: 'The platform is isolated from the vibration and sits under a large canopy. Fit a driven or a pad foot drum below and see it on the machine.',
      stats: [
        { label: 'Station', value: m.station.join(' · ') },
        { label: 'Cluster', value: m.cluster.join(' · ') },
        { label: 'Service', value: m.structure.slice(1).join(' · ') },
        { label: 'Height', value: `${fmt.mm(D.heightOverCanopyMm)} over the canopy, ${fmt.mm(D.heightMm)} without` },
        { label: 'Electrical', value: m.electrical },
      ],
      side: 'left',
      extra: 'attachments',
    },
  ];
}
