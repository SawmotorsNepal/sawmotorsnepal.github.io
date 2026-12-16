import { enginesOf, type FormaSpec, type MachineSpec } from './machines';
import { gearsText, type DriveType, type TractorModel } from './tractors';

/**
 * Chapter 2 has four scenes: the hydraulics, then three looks into the running engine.
 * Ranges are chapter coordinates; the gaps between them are camera moves. No three.js
 * here: the panels are part of the first paint, the 3D code is not.
 */
export type EngineScene = 'power' | 'coolant' | 'exhaust';
export type Scene = 'hydraulics' | EngineScene;

export const SCENES: Record<Scene, { label: string; window: readonly [number, number] }> = {
  hydraulics: { label: 'Hydraulics', window: [1, 1.26] },
  power: { label: 'Power', window: [1.3, 1.51] },
  coolant: { label: 'Coolant', window: [1.54, 1.73] },
  exhaust: { label: 'Exhaust', window: [1.765, 1.95] },
};
export const SCENE_ORDER: readonly Scene[] = ['hydraulics', 'power', 'coolant', 'exhaust'];
export const ENGINE_SCENES: readonly EngineScene[] = ['power', 'coolant', 'exhaust'];

/** Scene on stage at a chapter coordinate, or null outside Chapter 2. */
export function sceneAt(cf: number): Scene | null {
  if (cf < 1 || cf >= 2) return null;
  let current: Scene = 'hydraulics';
  for (const id of SCENE_ORDER) if (cf >= SCENES[id].window[0] - 0.02) current = id;
  return current;
}

export interface Station {
  name: string;
  role: string;
  /** Length of the leader line in px: positive puts the label above the part. */
  lead: number;
}

/** The standard engine cleans its exhaust (FC-21 and compactor; on the FC-15 it is an option). */
export const hasAts = (m: FormaSpec): boolean => enginesOf(m)[0].afterTreatment === 'standard';

/** Numbered stations per scene, in flow order. Figures come from the machine spec. */
export function stationsFor(scene: EngineScene, m: MachineSpec, tractor: TractorModel, drive: DriveType): readonly Station[] {
  if (m.kind === 'tractor') return tractorStations(scene, tractor, drive);
  switch (scene) {
    case 'power': {
      const engine: Station[] = [
        { name: 'Cylinders', role: 'burning fuel drives the pistons down', lead: 104 },
        { name: 'Crankshaft', role: 'turns that push into rotation', lead: -84 },
      ];
      if (m.kind === 'compactor') {
        return [
          ...engine,
          { name: 'Pump drive', role: 'hands the rotation on to the hydraulic pumps', lead: 74 },
          { name: 'Hydraulic pumps', role: 'one each for travel, vibration and steering', lead: -64 },
        ];
      }
      const { forwardSpeeds, reverseSpeeds } = m.transmission;
      return [
        ...engine,
        m.kind === 'crane'
          ? { name: 'Clutch', role: 'single dry friction plate, hydraulic', lead: 74 }
          : { name: 'Torque converter', role: 'fluid coupling to the gearbox', lead: 74 },
        { name: 'Gearbox', role: `${forwardSpeeds} forward and ${reverseSpeeds} reverse speeds, on to both axles`, lead: -64 },
      ];
    }
    case 'coolant':
      return [
        { name: 'Water pump', role: 'pushes coolant into the engine', lead: -92 },
        { name: 'Block & head', role: 'takes heat from the cylinders', lead: 44 },
        { name: 'Thermostat', role: 'opens once the engine is warm', lead: 44 },
        { name: 'Radiator', role: 'fan and fins carry the heat away', lead: -64 },
      ];
    case 'exhaust':
      return [
        { name: 'Manifold', role: 'collects burnt gas from all four cylinders', lead: -96 },
        { name: 'Turbocharger', role: 'the gas spins it, and it presses fresh air into the engine', lead: -58 },
        hasAts(m)
          ? { name: 'After-treatment', role: `${m.kind === 'compactor' ? 'AdBlue' : 'the ATS'} cleans the gas for emission control`, lead: 26 }
          : { name: 'Silencer', role: 'takes the noise out of the pulses', lead: 26 },
        m.kind === 'backhoe'
          ? { name: 'Exhaust stack', role: 'releases the gas above cab height', lead: 12 }
          : { name: 'Exhaust stack', role: 'releases the gas above the hood', lead: 46 },
      ];
  }
}

/** What the clutch of this model does, from the wording of its leaflet. */
const clutchRole = (clutch: string): string => {
  if (!/dual|double/i.test(clutch)) return 'single: links the engine to the gearbox';
  if (/single/i.test(clutch)) return 'single, or dual as an option: the second one drives the PTO';
  return `${/double/i.test(clutch) ? 'double' : 'dual'}: one drives the wheels, the other the PTO`;
};

function tractorStations(scene: EngineScene, t: TractorModel, drive: DriveType): readonly Station[] {
  switch (scene) {
    case 'power':
      return [
        { name: 'Cylinders', role: 'burning fuel drives the pistons down', lead: 96 },
        { name: 'Crankshaft', role: 'turns that push into rotation', lead: -84 },
        { name: 'Clutch', role: clutchRole(t.clutch), lead: 74 },
        { name: 'Gearbox', role: `${t.gears ? `${gearsText(t)}, ` : ''}on to ${drive === '4wd' ? 'all four wheels' : 'the rear wheels'} and the PTO shaft`, lead: -64 },
      ];
    case 'coolant':
      return [
        { name: 'Water pump', role: 'pushes coolant into the engine', lead: -92 },
        { name: 'Block & head', role: 'takes heat from the cylinders', lead: 44 },
        { name: 'Thermostat', role: 'opens once the engine is warm', lead: 44 },
        { name: 'Radiator', role: 'fan and fins carry the heat away', lead: 42 },
      ];
    case 'exhaust':
      return [
        { name: 'Manifold', role: `collects burnt gas from all ${t.engine.cylinders === 3 ? 'three' : 'four'} cylinders`, lead: -96 },
        ...(t.engine.turbo ? [{ name: 'Turbocharger', role: 'the gas spins it, and it presses fresh air into the engine', lead: -58 }] : []),
        { name: 'Silencer', role: 'takes the noise out of the pulses', lead: 26 },
        { name: t.id === 'veer3000' ? 'Outlet' : 'Exhaust stack', role: t.id === 'veer3000' ? 'lets the gas out near the ground' : 'releases the gas above the hood', lead: t.id === 'veer3000' ? 34 : -34 }, // below the tip, clear of the top bar
      ];
  }
}
