import { Color, Vector2, Vector3 } from 'three';

/**
 * Uniform objects shared BY REFERENCE across many materials. Updating `.value`
 * once per frame (in the Director's useFrame) updates every material that holds
 * the same object — no per-material bookkeeping, no React involvement.
 */
export const globalUniforms = {
  uTime: { value: 0 },
  // Blueprint / X-ray scan (patched into every machine PBR material)
  uBpReveal: { value: 0 },
  uBpXray: { value: 0 },
  uBpScanMin: { value: -5 },
  uBpScanMax: { value: 8 },
  uBpTime: { value: 0 },
  uBpColor: { value: new Color('#36c6ff') },
  uBpBase: { value: new Color('#041019') },
  // Hydraulic emphasis (Chapter 2)
  uHydFocus: { value: 0 },
  // Engine-bay cutaway (second half of Chapter 2): the hood dissolves into a wire cage
  // inside this world-space box. Below `uCutWaist.x` the box narrows to ±`uCutWaist.y`,
  // so it can reach down between the wheels without touching them.
  uCut: { value: 0 },
  uCutMin: { value: new Vector3() },
  uCutMax: { value: new Vector3() },
  uCutWaist: { value: new Vector2() },
  // The same opening for the oil lines, but only in the engine scenes: in the compactor's
  // drum they are part of the story.
  uHoseCut: { value: 0 },
};

/** Extra opening asked for by a rig, 0 … 1 (the compactor's drum). The Director merges it into `uCut`. */
export const cutaway = { value: 0 };

/** Describes the region that `uCut` opens: the engine bay, or the drum. Called by the active rig. */
export function setEngineBay(min: readonly [number, number, number], max: readonly [number, number, number], waistY: number, waistHalfWidth: number): void {
  globalUniforms.uCutMin.value.set(...min);
  globalUniforms.uCutMax.value.set(...max);
  globalUniforms.uCutWaist.value.set(waistY, waistHalfWidth);
}

// ─────────────────────────────────────────────────────────────────────────────
// Pivot palette — one matrix per moving joint, indexed by the `aPart` attribute
// ─────────────────────────────────────────────────────────────────────────────

/** Upper bound of moving joints per machine (backhoe ≈ 52, cranes ≈ 39, compactor ≈ 25). */
export const MAX_PIVOTS = 54;
/** Upper bound of plain-coloured surfaces merged into one draw call. */
export const MAX_SURFACES = 20;

/**
 * World matrices of every joint, packed as 3 rows (vec4) per joint. All machine
 * materials read the same array, so moving the whole rig costs one small upload.
 */
export const pivotUniform = { value: new Float32Array(MAX_PIVOTS * 12) };

/** Per-surface PBR parameters: A = rgb + metalness, B = emissive rgb + roughness. */
export const surfaceUniforms = {
  uSurfA: { value: new Float32Array(MAX_SURFACES * 4) },
  uSurfB: { value: new Float32Array(MAX_SURFACES * 4) },
};

// ─────────────────────────────────────────────────────────────────────────────
// Hydraulic circuits
// ─────────────────────────────────────────────────────────────────────────────

export const CIRCUIT_IDS = [
  'supply',
  'lift',
  'extension',
  'hoist',
  'steering',
  'support',
  'loader',
  'boom',
  'dipper',
  'bucket',
  'slew',
  // soil compactor: the closed travel loop and the vibration motor
  'travel',
  'vibration',
] as const;

export type CircuitId = (typeof CIRCUIT_IDS)[number];

export const CIRCUIT_INDEX = Object.fromEntries(CIRCUIT_IDS.map((id, i) => [id, i])) as Record<CircuitId, number>;

/** Live pressure / flow phase per circuit; every hose and sleeve shares these arrays. */
export const hydraulicUniforms = {
  uPressures: { value: new Float32Array(CIRCUIT_IDS.length) },
  uFlowPhases: { value: new Float32Array(CIRCUIT_IDS.length) },
};

/** Current simulated pressure (0..1) of one circuit. */
export const circuitPressure = (id: CircuitId): number => hydraulicUniforms.uPressures.value[CIRCUIT_INDEX[id]];

/** Velocity-derived drive signal per circuit, written by the active rig each frame. */
export const circuitDrive = Object.fromEntries(CIRCUIT_IDS.map((id) => [id, { velocity: 0, load: 0 }])) as Record<
  CircuitId,
  { velocity: number; load: number }
>;

// ─────────────────────────────────────────────────────────────────────────────
// Engine bay: coolant, air, exhaust gas, power
// ─────────────────────────────────────────────────────────────────────────────

/** Everything that flows in the engine bay. The kind picks the colour ramp in the shader. */
const LINES = {
  // coolant
  return: 0,
  jacket: 0,
  bypass: 0,
  supply: 0,
  core: 0,
  // exhaust gas
  manifold: 1,
  exhaust: 1,
  stack: 1,
  // air
  intake: 2,
  boost: 2,
  // rotation leaving the crankshaft
  drive: 3,
} as const;

export type EngineLine = keyof typeof LINES;
export const ENGINE_LINES = Object.keys(LINES) as EngineLine[];
export const LINE_INDEX = Object.fromEntries(ENGINE_LINES.map((id, i) => [id, i])) as Record<EngineLine, number>;

/** Additive glass parts and the burning charge in each cylinder. */
export const ENGINE_GLOWS = ['block', 'intakePipe', 'exhaustPipe', 'treatment', 'charge1', 'charge2', 'charge3', 'charge4'] as const;
export type EngineGlow = (typeof ENGINE_GLOWS)[number];
export const GLOW_INDEX = Object.fromEntries(ENGINE_GLOWS.map((id, i) => [id, i])) as Record<EngineGlow, number>;

const kinds = new Float32Array(ENGINE_LINES.length * 2);
ENGINE_LINES.forEach((id, i) => (kinds[i * 2] = LINES[id]));

export const engineUniforms = {
  /** Per line: inlet heat, outlet heat, flow, phase. Illustrative, 0 cold … 1 hot. */
  uLines: { value: new Float32Array(ENGINE_LINES.length * 4) },
  /** Per line: kind, visibility. */
  uKinds: { value: kinds },
  /** Per glass part: colour × level, fill. */
  uGlows: { value: new Float32Array(ENGINE_GLOWS.length * 4) },
};

/** Inputs of the engine model, damped by the Director from the scroll position. */
export interface EngineDrive {
  /** Engine speed as a share of rated speed, 0 … 1. */
  speed: number;
  /** How warm the coolant is, 0 … 1. */
  heat: number;
  /** Thermostat opening, 0 … 1. */
  thermostat: number;
  /** Which scene is on stage, each 0 … 1. */
  power: number;
  coolant: number;
  exhaust: number;
}

/** Live state of the engine model: written by the Director, read by the 3D engine. */
export const engineDrive: EngineDrive = { speed: 0, heat: 0, thermostat: 0, power: 0, coolant: 0, exhaust: 0 };

const COLD = 0.04;

function setLine(id: EngineLine, dt: number, inlet: number, outlet: number, flow: number, level: number) {
  const i = LINE_INDEX[id];
  const L = engineUniforms.uLines.value;
  L[i * 4] = inlet;
  L[i * 4 + 1] = outlet;
  L[i * 4 + 2] = flow;
  L[i * 4 + 3] += dt * 2.1 * flow;
  kinds[i * 2 + 1] = level;
}

export function setGlow(id: EngineGlow, r: number, g: number, b: number, fill: number): void {
  engineUniforms.uGlows.value.set([r, g, b, fill], GLOW_INDEX[id] * 4);
}

/**
 * One step of the engine's flows.
 *   coolant, cold engine   pump → block & head → bypass → pump
 *   coolant, warm engine   pump → block & head → thermostat → radiator → pump
 *   air and gas            air cleaner → turbocharger → cylinders → manifold → turbine
 *                          → silencer or after-treatment → stack
 */
export function stepEngine(dt: number, d: EngineDrive): void {
  const open = d.thermostat;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const intoRadiator = mix(COLD, d.heat, open);
  setLine('return', dt, COLD, COLD + 0.08 * open, open, d.coolant);
  setLine('jacket', dt, mix(d.heat * 0.82, 0.16, open), d.heat, 1, d.coolant);
  setLine('bypass', dt, d.heat, d.heat * 0.94, 1 - 0.92 * open, d.coolant);
  setLine('supply', dt, intoRadiator, intoRadiator, open, d.coolant);
  setLine('core', dt, intoRadiator, COLD, open, d.coolant);

  const gas = 0.35 + 0.65 * d.speed;
  setLine('manifold', dt * 1.6, 1, 0.82, gas, d.exhaust);
  setLine('exhaust', dt * 1.4, 0.72, 0.4, gas, d.exhaust);
  setLine('stack', dt * 1.4, 0.4, 0.12, gas, d.exhaust);
  const air = Math.max(d.exhaust, d.power);
  setLine('intake', dt * 1.3, 0, 0.05, gas, air);
  setLine('boost', dt * 1.3, 0.75, 0.9, gas, air);
  setLine('drive', dt * 1.5, 0, 0, 0.3 + 0.7 * d.speed, d.power);

  const warm = d.heat * 0.65 * Math.max(d.coolant, 0.35);
  setGlow('block', mix(0.038, 1, warm), mix(0.565, 0.255, warm), mix(1, 0.025, warm), 0);
  // The air and exhaust pipes stay faintly visible in the other scenes, for orientation.
  const a = Math.max(air, 0.12);
  const e = Math.max(d.exhaust, 0.1);
  setGlow('intakePipe', 0.16 * a, 0.5 * a, 0.85 * a, 0);
  setGlow('exhaustPipe', 1.1 * e, 0.42 * e, 0.14 * e, 0);
  setGlow('treatment', 0.35 * e, 0.75 * e, 1.0 * e, 0.03);
}

export function resetHydraulics(): void {
  for (let i = 0; i < ENGINE_LINES.length; i++) engineUniforms.uLines.value[i * 4 + 3] = 0;
  hydraulicUniforms.uPressures.value.fill(0);
  hydraulicUniforms.uFlowPhases.value.fill(0);
  for (const id of CIRCUIT_IDS) {
    circuitDrive[id].velocity = 0;
    circuitDrive[id].load = 0;
  }
}
