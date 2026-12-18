import type { ChapterContent } from './chapters';
import { SCENES, type EngineScene } from './engineScenes';
import { ACE_TAGLINE, DRIVE_LABEL, drivesOf, figuresOf, frontTyres, gearsText, leftRight, liftText, metres, productOfModel, rearTyres, reverseText, span, speedNote, speedText, TRACTORS, type DriveType, type TractorEngine, type TractorModel } from './tractors';
import { grouped } from '../lib/text';

/**
 * Chapter texts of the ACE tractors, generated from `tractors.ts`. A figure that the
 * leaflet does not print leaves its line out, so nothing is ever filled in by guess.
 */

export const TRACTOR_KICKERS = {
  1: 'Arrival, Silhouette & Scale',
  2: 'Hydraulic Lift & Fluid Flow',
  3: 'Three-Point Linkage, Draft Control & PTO',
  4: 'Drivetrain, Brakes & Turning Circle',
  5: 'Operator Station & Equipment',
} as const;

const NB = ' ';
type Stat = { label: string; value: string };
/** Lines without a published figure are dropped. */
const stats = (...list: readonly (readonly [label: string, value: string | undefined])[]): Stat[] => list.flatMap(([label, value]) => (value ? [{ label, value }] : []));

export const enginePower = (e: TractorEngine) => `${e.powerHp}${NB}HP${e.powerKw ? ` (${e.powerKw}${NB}kW)` : ''}${e.ratedRpm ? ` @${NB}${e.ratedRpm}${NB}rpm` : ''}`;
export const engineTorque = (e: TractorEngine) => (e.maxTorqueNm ? `${e.maxTorqueNm}${NB}Nm${e.maxTorqueRpm ? ` @${NB}${e.maxTorqueRpm}${NB}rpm` : ''}` : undefined);
export const ptoTorque = (m: TractorModel) => (m.pto.torqueNm ? `${m.pto.torqueNm}${NB}Nm` : undefined);
export const AIR_CLEANER = 'Dry, with clogging sensor';

/** How the power strokes of the engine follow each other. */
const STROKES: Record<TractorEngine['cylinders'], string> = {
  2: 'Between their power strokes the heavy flywheel keeps the crankshaft turning.',
  3: 'Their power strokes follow each other every 240° of the crankshaft.',
  4: 'One of the four is always on its power stroke.',
};

/** Equipment of this model that Chapter 5 can put on the tractor (see AttachmentToggles). */
export const fittings = (m: TractorModel, drive: DriveType) => {
  const front = figuresOf(m, drive).frontWeight;
  return {
    front: front !== undefined && front !== 'No',
    rear: m.rearWeight !== undefined && m.rearWeight !== 'No',
    hitch: m.trailerHitch !== undefined,
    rops: m.id === 'veer3000',
    beacon: m.id === 'ace100',
  };
};

const enginePanel = (scene: EngineScene, kicker: string) => ({ index: 2 as const, window: SCENES[scene].window, scene, kicker, side: 'left' as const, extra: scene });

export function tractorChapters(m: TractorModel, drive: DriveType): ChapterContent[] {
  const e = m.engine;
  const F = figuresOf(m, drive);
  const power = F.steering === 'Power';
  const h = m.hydraulics;
  const count = { 2: 'two', 3: 'three', 4: 'four' }[e.cylinders];
  const { station } = m.look;
  const lift = liftText(m);
  const four = drive === '4wd';
  const { withBrakes, withoutBrakes } = F.turningMm;
  const circle = withoutBrakes
    ? ` The tractor drives once around its published turning circle: the outer front wheel follows the dashed line${withBrakes ? '. With one rear wheel braked it turns on the solid one' : ''}.`
    : withBrakes?.radiusM && withBrakes.radiusM.length > 1
      ? ` The leaflet prints two turning radii, ${withBrakes.radiusM.map((r) => `${r}${NB}m`).join(' and ')}. The tractor drives once around the larger circle.`
      : withBrakes
      ? ' The tractor drives once around its published turning circle, with one rear wheel braked.'
      : ' The leaflet gives no confirmed turning circle, so the steering angle shown is only an example.';
  const down = m.id === 'veer3000';
  const siblings = TRACTORS[productOfModel(m.id)].models.length > 1;
  const choice = [siblings && 'a model', drivesOf(m).length > 1 && (siblings ? 'its drive' : 'the drive')].filter(Boolean).join(' and ');
  return [
    {
      index: 1,
      window: [-0.02, 0.95], // fully there at the exact start of the chapter
      kicker: TRACTOR_KICKERS[1],
      title: m.name,
      lead: ACE_TAGLINE,
      body: `${m.highlight}.${choice ? ` Choose ${choice}: the tractor and every figure change with it.` : ` ${e.cylinders} cylinders and ${drivesOf(m)[0] === '4wd' ? 'four' : 'two'} driven wheels in a tractor ${metres(F.lengthMm)} long.`}`,
      stats: stats(
        ['Power', `${e.powerHp}${NB}HP`],
        [F.weightNote ? `Weight, ${F.weightNote}` : 'Weight', `${grouped(F.weightKg)}${NB}kg`],
        ['Drive', DRIVE_LABEL[drive]],
        ['Lift capacity', lift],
        ['Gearbox', m.gears && [gearsText(m), m.gears.type?.toLowerCase()].filter(Boolean).join(', ')],
        ['Forward speed', speedText(m)],
        ['Wheelbase', `${grouped(F.wheelbaseMm)}${NB}mm`],
        ['Ground clearance', F.clearanceMm ? `${grouped(F.clearanceMm)}${NB}mm` : undefined],
        ['Length × height', `${grouped(F.lengthMm)} × ${grouped(F.heightMm)}${NB}mm${F.heightNote ? ` (${F.heightNote})` : ''}`],
        ['Best suited for', m.suitableFor?.join(' · ')],
      ),
      side: 'left',
      extra: 'tractorModel',
    },
    {
      index: 2,
      window: SCENES.hydraulics.window,
      scene: 'hydraulics',
      kicker: TRACTOR_KICKERS[2],
      title: 'Oil that does the lifting',
      body: `The engine drives a pump. Its oil raises the lift arms behind the seat${power ? ' and helps to turn the front wheels' : ''}. Each line lights up as the pressure builds.`,
      stats: stats(
        ['Lift capacity', lift && `${lift} at the hitch`],
        ['Three-point linkage', h.linkage],
        ['Draft control', h.draftControl],
        ['Spool valves', h.spoolValves],
        ['Auxiliary circuit', h.auxiliary],
        ['Control valve (DCV)', m.electrical.dcv],
        ['Pump', h.pumpLpm ? `${h.pumpLpm}${NB}lpm` : undefined],
        ['System', h.system],
        ['Steering', F.steering && `${F.steering}${F.steeringOilL ? `, ${F.steeringOilL}${NB}L oil` : ''}`],
        ['Hydraulic + transmission oil', F.hydraulicOilL ? `${F.hydraulicOilL}${NB}L${F.hydraulicOilNote ? ` (${F.hydraulicOilNote})` : ''}` : undefined],
      ),
      side: 'left',
    },
    {
      ...enginePanel('power', 'Engine at Work'),
      title: `${e.powerHp}${NB}HP at work`,
      body: `Each of the ${count} cylinders draws in air, compresses it, burns fuel and pushes out the gas. ${STROKES[e.cylinders]} Scroll to run the engine up${e.ratedRpm ? ` to ${e.ratedRpm} rpm` : ''}.`,
      stats: stats(
        ['Engine', `${e.make} ${e.model}${e.coldStartKit ? ' (cold start kit optional)' : ''}`],
        ['Rated power', enginePower(e)],
        ['Max torque', engineTorque(e)],
        ['Torque at the PTO', ptoTorque(m)],
        ['Cylinders', `${e.cylinders}, bore and stroke ${e.boreMm} / ${e.strokeMm}${NB}mm, ${grouped(e.displacementCc)}${NB}cc`],
        ['Idle speed', e.idle && `${e.idle} rpm`],
        ['Clutch', m.clutch],
        ['Engine oil', m.engineOilL ? `${m.engineOilL}${NB}L` : undefined],
        ['Fuel tank', m.fuelTankL ? `${m.fuelTankL}${NB}L` : undefined],
      ),
    },
    {
      ...enginePanel('coolant', 'Engine Cooling & Coolant Flow'),
      title: 'Follow the coolant',
      body: 'Coolant picks up heat around the cylinders and gives it up in the radiator behind the grille. While the engine is cold, the thermostat keeps it in a short bypass loop. Scroll to warm it up.',
      stats: stats(['Engine', `${e.make} ${e.model}, ${e.cylinders}-cylinder`], ['Displacement', `${grouped(e.displacementCc)}${NB}cc`]),
    },
    {
      ...enginePanel('exhaust', 'Air & Exhaust Flow'),
      title: e.turbo ? 'Exhaust that earns its way' : down ? 'In through the filter, out below the hood' : 'In through the filter, out through the stack',
      body: e.turbo
        ? `Burnt gas still carries energy. It spins the turbocharger, which presses more fresh air into the cylinders. That is how ${grouped(e.displacementCc)} cc give ${e.powerHp} HP.`
        : `This engine breathes by itself: each piston draws its air through the dry air cleaner. The burnt gas passes the silencer and ${down ? 'leaves downwards, away from the operator' : 'leaves through the stack beside the hood'}.`,
      stats: stats(['Aspiration', e.aspiration], ['Air cleaner', AIR_CLEANER], ['Outlet', down ? 'Down draft exhaust' : undefined]),
    },
    {
      index: 3,
      window: [2, 2.95],
      kicker: TRACTOR_KICKERS[3],
      title: lift ? `Raises ${lift}` : 'Lift, lower, drive',
      body: `The linkage raises the implement and sets it down, draft control holds it at working depth, and the PTO shaft drives it. The tool shown is ${m.rotavatorFt ? `a ${m.rotavatorFt} ft rotavator, as its leaflet recommends` : 'an example; the leaflet names none'}.`,
      stats: stats(
        ['Lift capacity', lift && `${lift} at the hitch`],
        ['Linkage', h.linkage],
        ['Draft control', h.draftControl],
        ['PTO speed', `${m.pto.speeds}${NB}rpm`],
        ['PTO power', m.pto.hp ? `${m.pto.hp}${NB}HP` : undefined],
        ['PTO torque', ptoTorque(m)],
        ['PTO shaft', m.pto.splines ? `${m.pto.splines} splines` : undefined],
        ['PTO control', m.pto.actuation],
        ['Best suited for', m.suitableFor?.join(' · ')],
      ),
      side: 'left',
      extra: 'tractorWork',
    },
    {
      index: 4,
      window: [3, 3.95],
      kicker: TRACTOR_KICKERS[4],
      title: four ? 'All four wheels pull' : 'Two wheels drive, two steer',
      body: `${four ? 'A propeller shaft under the gearbox drives the front axle, whose large lugged tyres pull and steer.' : 'The front wheels roll on ribbed tyres, which hold their line and turn easily.'}${circle}`,
      stats: stats(
        ['Gearbox', m.gears && [gearsText(m), m.gears.type].filter(Boolean).join(', ')],
        ['Clutch', m.clutch],
        ['Forward speed', speedNote(m)],
        ['Reverse speed', reverseText(m)],
        ['Final drive', m.finalDrive],
        ['Differential lock', m.diffLock],
        ['Front axle', m.frontAxle],
        ['Steering', F.steering],
        ['Brakes', m.brakes.actuation ? `${m.brakes.service}, ${m.brakes.actuation.toLowerCase()}` : m.brakes.service],
        ['Parking brake', m.brakes.parking],
        ['Turning circle, with brakes', leftRight(F.turningMm.withBrakes)],
        ['Turning circle, without', leftRight(F.turningMm.withoutBrakes)],
        ['Tyres front / rear', `${frontTyres(F)} / ${rearTyres(F)}`],
        ['Track front', F.trackMm && span(F.trackMm.front)],
        ['Track rear', F.trackMm && span(F.trackMm.rear)],
      ),
      side: 'left',
      extra: 'tractorDrive',
    },
    {
      index: 5,
      window: [4, 4.6],
      kicker: TRACTOR_KICKERS[5],
      title: station === 'cabin' ? 'A cabin with its own climate' : station === 'canopy' ? 'Shade over the seat' : 'An open seat, a clear view',
      body: `${
        station === 'cabin'
          ? 'Closed, glazed on all sides and air-conditioned, with suspended pedals.'
          : station === 'canopy'
            ? `The sun roof stands on ${m.rops === 'Yes' ? 'a roll-over protection structure (ROPS)' : 'a frame'} behind the seat.`
            : 'Seat, levers and steering wheel stand free, so the implement and both rear wheels are in sight.'
      }${Object.values(fittings(m, drive)).some(Boolean) ? ' Fit the equipment below and see it on the tractor.' : ''}`,
      stats: stats(
        ['Seat', m.seat],
        ['Features', m.features?.join(' · ')],
        ['Fuel gauge', m.fuelGauge],
        ['Front tow hook', m.towHook],
        ['Trailer hitch', m.trailerHitch],
        ['Front weight', F.frontWeight],
        ['Rear weight', m.rearWeight],
        ['ROPS', m.rops],
        ['Battery', m.electrical.battery],
        ['Alternator', m.electrical.alternator],
        ['Trailer socket', m.electrical.socket],
        ['Height', `${metres(F.heightMm)}${F.heightNote ? ` (${F.heightNote})` : ''}`],
      ),
      side: 'left',
      extra: 'attachments',
    },
  ];
}
