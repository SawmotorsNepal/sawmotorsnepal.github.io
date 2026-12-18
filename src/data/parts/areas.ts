import { craneModel, MACHINES, type CraneModelId, type MachineKind, type ModelId, type ProductId } from '../machines';
import { tractorModel, type TractorModelId } from '../tractors';
import { TRACTOR_AREAS, type AreaId as TractorAreaId } from './catalogue';

/**
 * The areas of each kind of machine, as the parts pages and the 3D model divide it. The ids are
 * also the names of the pieces in the 3D rigs (`userData.piece`).
 */
export type AreaId =
  | TractorAreaId
  | 'transmission'
  | 'axles'
  | 'boom'
  | 'hoist'
  | 'cabin'
  | 'chassis'
  | 'slewing'
  | 'crane-cab'
  | 'loader'
  | 'backhoe'
  | 'stabilizers'
  | 'drive'
  | 'drum'
  | 'frames';

export interface Area {
  id: AreaId;
  name: string;
  /** What a customer looks for in it. */
  hint: string;
}

const A = (id: AreaId, name: string, hint: string): Area => ({ id, name, hint });

const ENGINE = A('engine', 'Engine', 'Engine block, cylinder head, injection, filters, belts');
const COOLING = A('cooling', 'Cooling, air and exhaust', 'Radiator, fan, hoses, air cleaner, silencer');
const ELECTRICAL = A('electrical', 'Electrical', 'Battery, starter, alternator, lamps, switches, wiring');
const WHEELS = A('wheels', 'Wheels and tyres', 'Rims, tyres, tubes, wheel nuts');

export const AREAS: Readonly<Record<MachineKind, readonly Area[]>> = {
  tractor: TRACTOR_AREAS,
  crane: [
    ENGINE,
    COOLING,
    ELECTRICAL,
    A('transmission', 'Clutch and gearbox', 'Clutch, gearbox, propeller shafts'),
    A('axles', 'Axles and brakes', 'Front and rear axle, leaf springs, brake chambers'),
    A('steering', 'Steering', 'Steering unit, steering cylinders, articulation'),
    A('hydraulics', 'Hydraulic pump and valves', 'Pump, control valve, filters, hoses, lift and extension cylinders'),
    A('slewing', 'Slewing', 'Slewing ring, slewing motor and gearbox, upper frame'),
    A('boom', 'Boom and fly jib', 'Boom sections, slide pads, head sheaves, fly jib'),
    A('hoist', 'Winch, rope and hook', 'Winch, hydraulic motor, rope, hook block'),
    A('cabin', 'Cabin and controls', 'Cabin, glass, seat, levers, instrument cluster'),
    A('chassis', 'Chassis and outriggers', 'Front and rear frame, outriggers, counterweight'),
    WHEELS,
  ],
  truck: [
    ENGINE,
    COOLING,
    ELECTRICAL,
    A('transmission', 'Clutch and gearbox', 'Clutch, gearbox, crawler gear, propeller shafts'),
    A('axles', 'Axles, suspension and brakes', 'Steered and driven axles, springs, brakes'),
    A('steering', 'Steering', 'Steering gear, linkage'),
    A('chassis', 'Chassis and outriggers', 'Frame, outrigger beams and jacks'),
    A('slewing', 'Slewing', 'Slewing ring, slewing drive'),
    A('boom', 'Boom and lattice jib', 'Boom sections, slide pads, head, lattice jib'),
    A('hoist', 'Winches, rope and hook', 'Main and auxiliary winch, rope, hook block'),
    A('hydraulics', 'Hydraulic pump and valves', 'Pump, valves, derricking and telescoping cylinders'),
    A('cabin', 'Driver’s cab', 'Cab, glass, seats, mirrors'),
    A('crane-cab', 'Crane cab', 'Operator’s cab, joysticks, safe load indicator'),
    WHEELS,
  ],
  backhoe: [
    ENGINE,
    COOLING,
    ELECTRICAL,
    A('transmission', 'Transmission', 'Torque converter, synchro shuttle gearbox'),
    A('axles', 'Axles and brakes', 'Front drive axle, rear axle, wet disc brakes'),
    A('steering', 'Steering', 'Steering unit, steering cylinder'),
    A('hydraulics', 'Hydraulic pump and valves', 'Pump, control valves, hoses, filters'),
    A('loader', 'Loader', 'Loader arms, bucket, cylinders, cutting edge'),
    A('backhoe', 'Backhoe', 'Boom, dipper, bucket, teeth, swing, cylinders'),
    A('stabilizers', 'Stabilizers', 'Stabilizer legs, pads, cylinders'),
    A('cabin', 'Cabin and controls', 'Cabin, glass, seat, levers, instruments'),
    A('body', 'Bonnet, frame and fenders', 'Bonnet, main frame, fenders, steps, counterweight, toolbox'),
    WHEELS,
  ],
  compactor: [
    ENGINE,
    COOLING,
    ELECTRICAL,
    A('drive', 'Hydrostatic drive', 'Travel and vibration pump, motors, axle'),
    A('drum', 'Drum and vibration', 'Drum, vibration bearings, rubber mounts, scrapers'),
    A('frames', 'Frames, hood and articulation', 'Front and rear frame, hood, articulation joint'),
    A('steering', 'Steering', 'Steering pump, steering cylinders'),
    A('hydraulics', 'Hydraulic tank and filters', 'Tank, filters, hoses'),
    A('cabin', 'Operator station', 'Platform, seat, console, canopy or cab'),
    A('wheels', 'Tyres and rear axle', 'Tyres, rims, wheel nuts'),
  ],
};

/** The areas of one machine: only the cranes that slew have a slewing area. */
export const areasOf = (id: ProductId, model?: ModelId): readonly Area[] => {
  const m = MACHINES[id];
  // A tractor lists the front axle of the drives it is built with: VEER 3000 and ACE 9000 have no 2WD.
  if (m.kind === 'tractor') {
    const t = tractorModel((model ?? m.models[0].id) as TractorModelId);
    return AREAS.tractor.filter((a) => (a.id !== 'front-axle' || !!t.drives['2wd']) && (a.id !== 'front-axle-4wd' || !!t.drives['4wd']));
  }
  if (m.kind !== 'crane') return AREAS[m.kind];
  const spec = craneModel((model ?? m.models[0].id) as CraneModelId);
  return AREAS.crane.filter((a) => a.id !== 'slewing' || !!spec.slewing);
};

/**
 * Names of the 3D model that mean another area on this kind of machine: the engine bay and
 * the parts that all machines share name their areas as a tractor does.
 */
export const ALIAS: Readonly<Record<MachineKind, Readonly<Partial<Record<string, AreaId>>>>> = {
  tractor: {},
  crane: { gearbox: 'transmission', clutch: 'transmission', body: 'chassis', controls: 'cabin' },
  truck: { gearbox: 'transmission', clutch: 'transmission', body: 'chassis', controls: 'cabin' },
  backhoe: { gearbox: 'transmission', clutch: 'transmission', controls: 'cabin' },
  compactor: { gearbox: 'drive', clutch: 'drive', body: 'frames', controls: 'cabin' },
};

/** Area of the parts that the 3D model does not name. */
export const BODY: Readonly<Record<MachineKind, AreaId>> = { tractor: 'body', crane: 'chassis', truck: 'chassis', backhoe: 'body', compactor: 'frames' };
