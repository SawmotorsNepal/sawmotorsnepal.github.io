import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { CIRCUIT_IDS, circuitDrive, cutaway, engineDrive, globalUniforms, hydraulicUniforms, resetHydraulics, stepEngine, type EngineDrive } from '../../shaders/uniforms';
import { layout } from '../../lib/layout';
import { extra, frameDelta, play, stage } from '../../lib/stage';
import { setDecalOpacity } from './parts/CanvasDecals';
import { setEngineBayVisible, setHydraulicsXray } from './parts/MachineMaterials';
import { clamp, dampFactor, ease, sampleScalar, type ScalarTrack } from '../../lib/tracks';

/** Machine-agnostic shader channels over the chapter coordinate. */
const GLOBAL_TRACKS = {
  /** Chapter 1: blueprint hologram → painted machine (scan sweep). */
  reveal: [
    [-1, 0],
    [0.04, 0],
    [0.55, 1],
  ],
  /** Chapter 2: x-ray the body so the circuits inside read clearly. */
  xray: [
    [-1, 0],
    [1.0, 0],
    [1.04, 0.82],
    [1.95, 0.82],
    [2.0, 0],
  ],
  /** Hydraulic emphasis: subtle everywhere, full in the first scene of Chapter 2. */
  hydFocus: [
    [-1, 0.12],
    [0.97, 0.12],
    [1.03, 1],
    [1.25, 1],
    [1.29, 0.1],
    [2.0, 0.12],
  ],
  /** Engine scenes: the hood dissolves and the engine bay opens. */
  cut: [
    [-1, 0],
    [1.24, 0],
    [1.31, 1],
    [1.94, 1],
    [1.985, 0],
  ],
} satisfies Record<string, ScalarTrack>;

/** The running engine: scene weights, engine speed, warm-up, thermostat. */
const ENGINE_TRACKS: Record<keyof EngineDrive, ScalarTrack> = {
  power: [
    [1.27, 0],
    [1.31, 1],
    [1.505, 1],
    [1.54, 0],
  ],
  coolant: [
    [1.505, 0],
    [1.54, 1],
    [1.73, 1],
    [1.765, 0],
  ],
  exhaust: [
    [1.73, 0],
    [1.765, 1],
    [1.95, 1],
    [1.975, 0],
  ],
  // Starts, idles, then runs up to rated speed while the reader scrolls.
  speed: [
    [1.28, 0],
    [1.32, 0.34],
    [1.37, 0.34],
    [1.46, 1],
  ],
  heat: [
    [1.5, 0.06],
    [1.62, 0.95],
  ],
  thermostat: [
    [1.61, 0],
    [1.67, 1],
  ],
};
const ENGINE_KEYS = Object.keys(ENGINE_TRACKS) as (keyof EngineDrive)[];

const smoothDir = new Float32Array(CIRCUIT_IDS.length).fill(1);

/**
 * Reading layout: the stage stands above text that a visitor may read without scrolling, so a
 * machine that arrives gets its paint by itself, within this many seconds.
 */
const ARRIVAL_S = 1.7;

/**
 * The Director runs FIRST every frame (priority −2). It:
 *  1. converts a pending product reset into `snapThisFrame` so every damped
 *     system in this same frame jumps exactly to Chapter-1 values;
 *  2. drives the shared shader uniforms (time, blueprint reveal, x-ray, engine bay);
 *  3. integrates the hydraulic circuits from the actuator velocities the active
 *     rig published last frame (pressure + flow phase per circuit);
 *  4. drives a machine on the spot where the front page asks for it.
 * Nothing here touches React state.
 */
export function Director() {
  const speed = useRef(0);
  /** `seen`: a painted machine has been on screen. Until then a picture stands in for it (StagePicture). */
  const arrival = useRef({ share: 1, seen: false });
  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const snap = transient.resetRequested;
    transient.snapThisFrame = snap;
    transient.resetRequested = false;

    if (snap) {
      resetHydraulics();
      globalUniforms.uTime.value = 0;
      globalUniforms.uBpTime.value = 0;
      smoothDir.fill(1);
      play.time = 0;
      play.metres = 0;
      arrival.current.share = arrival.current.seen ? 0 : 1;
    }

    globalUniforms.uTime.value += dt;
    globalUniforms.uBpTime.value += dt;

    // Speeds up and brakes like a heavy machine.
    speed.current += (extra('speed') - speed.current) * (snap ? 1 : dampFactor(2.2, dt));
    play.time += dt;
    play.metres += speed.current * dt;

    const cf = transient.cf;
    const k = snap ? 1 : dampFactor(6, dt);
    const g = globalUniforms;
    // The scan waits for its paint; when that arrives late it sweeps in from the start.
    let reveal = stage.painted ? sampleScalar(GLOBAL_TRACKS.reveal, cf) : 0;
    let kr = k;
    if (stage.painted && layout.reading && useExperienceStore.getState().page === 'machine') {
      const a = arrival.current;
      // The first one takes the place of its picture, which is already painted.
      if (!a.seen) kr = 1;
      a.seen = true;
      a.share = Math.min(1, a.share + dt / ARRIVAL_S);
      reveal = Math.max(reveal, ease(a.share));
    }
    g.uBpReveal.value += (reveal - g.uBpReveal.value) * kr;
    g.uBpXray.value += (sampleScalar(GLOBAL_TRACKS.xray, cf) - g.uBpXray.value) * k;
    g.uHydFocus.value += (sampleScalar(GLOBAL_TRACKS.hydFocus, cf) - g.uHydFocus.value) * k;
    setHydraulicsXray(g.uHydFocus.value > 0.35);
    const bay = sampleScalar(GLOBAL_TRACKS.cut, cf);
    g.uCut.value += (Math.max(bay, cutaway.value) - g.uCut.value) * k;
    g.uHoseCut.value += (bay - g.uHoseCut.value) * k;
    setDecalOpacity(g.uBpReveal.value * (1 - g.uBpXray.value) * (1 - g.uCut.value));

    // Engine bay: every input is damped, then one step moves all flows.
    const open = g.uCut.value > 0.002;
    setEngineBayVisible(open);
    for (const key of ENGINE_KEYS) engineDrive[key] += (sampleScalar(ENGINE_TRACKS[key], cf) - engineDrive[key]) * k;
    if (open || snap) stepEngine(dt, engineDrive);
    const t = transient.telemetry;
    t.engineSpeedPct = engineDrive.speed * 100;
    t.coolantHeatPct = engineDrive.heat * 100;
    t.thermostatPct = engineDrive.thermostat * 100;

    // Hydraulic circuits: pressure follows |actuator velocity| + static load;
    // flow phase is integrated so direction reversals are continuous.
    const kp = snap ? 1 : dampFactor(4, dt);
    const kd = dampFactor(5, dt);
    const pressures = hydraulicUniforms.uPressures.value;
    const phases = hydraulicUniforms.uFlowPhases.value;
    for (let i = 0; i < CIRCUIT_IDS.length; i++) {
      const drive = circuitDrive[CIRCUIT_IDS[i]];
      const speed = Math.abs(drive.velocity);
      const target = clamp(drive.load * 0.6 + speed * 0.95, 0, 1);
      pressures[i] += (target - pressures[i]) * kp;
      const dirTarget = speed > 0.02 ? Math.sign(drive.velocity) : smoothDir[i];
      smoothDir[i] += (dirTarget - smoothDir[i]) * kd;
      phases[i] += dt * (0.25 + 3.2 * speed) * smoothDir[i];
    }
  }, -2);

  return null;
}
