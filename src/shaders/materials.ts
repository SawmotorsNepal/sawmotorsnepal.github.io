import {
  AdditiveBlending,
  Color,
  DoubleSide,
  ShaderMaterial,
  type MeshDepthMaterial,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import hydraulicVert from './hydraulicFlow.vert.glsl?raw';
import hydraulicFrag from './hydraulicFlow.frag.glsl?raw';
import engineVert from './engineFlow.vert.glsl?raw';
import engineFrag from './engineFlow.frag.glsl?raw';
import plumeVert from './plume.vert.glsl?raw';
import plumeFrag from './plume.frag.glsl?raw';
import envelopeVert from './workingEnvelope.vert.glsl?raw';
import envelopeFrag from './workingEnvelope.frag.glsl?raw';
import compactionVert from './compaction.vert.glsl?raw';
import compactionFrag from './compaction.frag.glsl?raw';
import groundVert from './ground.vert.glsl?raw';
import groundFrag from './ground.frag.glsl?raw';
import backdropVert from './backdrop.vert.glsl?raw';
import backdropFrag from './backdrop.frag.glsl?raw';
import pivotPars from './pivot.pars.vert.glsl?raw';
import bpParsVert from './blueprint.pars.vert.glsl?raw';
import bpVert from './blueprint.vert.glsl?raw';
import bpParsFrag from './blueprint.pars.frag.glsl?raw';
import bpFn from './blueprint.fn.frag.glsl?raw';
import bpEarly from './blueprint.early.frag.glsl?raw';
import bpFrag from './blueprint.frag.glsl?raw';
import draftVert from './draft.vert.glsl?raw';
import draftFrag from './draft.frag.glsl?raw';
import {
  CIRCUIT_IDS,
  ENGINE_GLOWS,
  ENGINE_LINES,
  engineUniforms,
  globalUniforms,
  hydraulicUniforms,
  MAX_PIVOTS,
  MAX_SURFACES,
  pivotUniform,
  surfaceUniforms,
} from './uniforms';

const PIVOT_PARS = pivotPars.replaceAll('MAX_PIVOTS', String(MAX_PIVOTS));

// ─────────────────────────────────────────────────────────────────────────────
// 1. Hydraulic pressure / flow ShaderMaterial
// ─────────────────────────────────────────────────────────────────────────────

export type HydraulicMode = 'hose' | 'sleeve';

/** One material for EVERY hose (or sleeve): the circuit is a vertex attribute. */
export function createHydraulicMaterial(mode: HydraulicMode): ShaderMaterial {
  const sleeve = mode === 'sleeve';
  return new ShaderMaterial({
    name: `hydraulic-${mode}`,
    vertexShader: PIVOT_PARS + hydraulicVert.replaceAll('CIRCUIT_COUNT', String(CIRCUIT_IDS.length)),
    fragmentShader: hydraulicFrag,
    defines: sleeve ? { SLEEVE: '' } : {},
    uniforms: {
      uPivots: pivotUniform,
      uPressures: hydraulicUniforms.uPressures,
      uFlowPhases: hydraulicUniforms.uFlowPhases,
      uTime: globalUniforms.uTime,
      uFocus: globalUniforms.uHydFocus,
      uHoseCut: globalUniforms.uHoseCut,
      uCutMin: globalUniforms.uCutMin,
      uCutMax: globalUniforms.uCutMax,
      uColorIdle: { value: new Color('#1f7fbf') },
      uColorHot: { value: new Color('#ffb02e') },
      uBase: { value: new Color('#121417') },
    },
    transparent: sleeve,
    depthWrite: !sleeve,
    ...(sleeve ? { blending: AdditiveBlending } : {}),
  });
}

/** Coolant, air, exhaust gas and power in the engine bay: one material, one draw call. */
export function createEngineFlowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'engine-flow',
    vertexShader: PIVOT_PARS + engineVert.replaceAll('LINE_COUNT', String(ENGINE_LINES.length)),
    fragmentShader: engineFrag,
    uniforms: {
      uPivots: pivotUniform,
      uCut: globalUniforms.uCut,
      uLines: engineUniforms.uLines,
      uKinds: engineUniforms.uKinds,
    },
  });
}

/** Glass skins (block, pipes, after-treatment) and the burning charge in the cylinders. */
export function createEngineGlowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'engine-glow',
    vertexShader: PIVOT_PARS + engineVert.replaceAll('GLOW_COUNT', String(ENGINE_GLOWS.length)),
    fragmentShader: engineFrag,
    defines: { GLOW: '' },
    uniforms: { uPivots: pivotUniform, uCut: globalUniforms.uCut, uGlows: engineUniforms.uGlows },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

/** Puffs leaving the exhaust stack. */
export function createPlumeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'exhaust-plume',
    vertexShader: plumeVert,
    fragmentShader: plumeFrag,
    uniforms: {
      uTime: globalUniforms.uTime,
      uLevel: { value: 0 },
      uOrigin: { value: [0, 0, 0] },
      uDirection: { value: [0, 1, 0] },
    },
    transparent: true,
    depthWrite: false,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Working-envelope / reach-arc projection ShaderMaterial
// ─────────────────────────────────────────────────────────────────────────────

export function createEnvelopeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'working-envelope',
    vertexShader: envelopeVert,
    fragmentShader: envelopeFrag,
    uniforms: {
      uOrigin: { value: [0, 0] },
      uSize: { value: [1, 1] },
      uPivot: { value: [0, 0] },
      uRMin: { value: 1 },
      uRMax: { value: 10 },
      uAMin: { value: 0 },
      uAMax: { value: 1 },
      uRCur: { value: 1 },
      uACur: { value: 0 },
      uTip: { value: [0, 0] },
      uReveal: { value: 0 },
      uOpacity: { value: 0 },
      uTime: globalUniforms.uTime,
      uColor: { value: new Color('#2fb8ff') },
      uAccent: { value: new Color('#ffc341') },
      uWarn: { value: new Color('#ff6a3d') },
      uVLines: { value: new Array<number>(10).fill(0) },
      uVLineCount: { value: 0 },
      uVLineActive: { value: -1 },
      uHLines: { value: new Array<number>(4).fill(0) },
      uHLineCount: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
}

/** Soil under the compactor: stones, packing, pressure and vibration waves (Chapter 3). */
export function createCompactionMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'soil-compaction',
    vertexShader: compactionVert,
    fragmentShader: compactionFrag,
    uniforms: {
      uDrumX: { value: 1.49 },
      uDrumR: { value: 0.765 },
      uHalfWidth: { value: 1.065 },
      uLift: { value: 0.1 },
      uDepth: { value: 1.5 },
      uLength: { value: 5 },
      uRoll: { value: 0 },
      uPhase: { value: 0 },
      uVibration: { value: 0 },
      uForce: { value: 0 },
      uEffort: { value: 0 },
      uPads: { value: 0 },
      uOpacity: { value: 0 },
      uCold: { value: new Color('#2fb8ff') },
      uHot: { value: new Color('#ff9a2e') },
    },
    transparent: true,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Ground grid ShaderMaterial
// ─────────────────────────────────────────────────────────────────────────────

export function createGroundMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'ground-grid',
    vertexShader: groundVert,
    fragmentShader: groundFrag,
    uniforms: {
      uFloor: { value: new Color('#30343b') },
      uLine: { value: new Color('#4d5664') },
      uFocus: { value: [0, 0] },
      uFade: { value: 34 },
      uOpacity: { value: 1 },
      uSlide: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
  });
}

/** Studio wall behind the machine. `base` must be the page background. */
export function createBackdropMaterial(base: string): ShaderMaterial {
  return new ShaderMaterial({
    name: 'studio-backdrop',
    vertexShader: backdropVert,
    fragmentShader: backdropFrag,
    uniforms: {
      uBase: { value: new Color(base) },
      uGlow: { value: new Color('#39424e') },
      uCentre: { value: [0.62, 0.52] },
      uAspect: { value: 1.6 },
      uSpan: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Blueprint / X-ray scan — onBeforeCompile patch for PBR materials
// ─────────────────────────────────────────────────────────────────────────────

export interface MachinePatch {
  /** Hologram ⇄ paint scan (Chapter 1) and x-ray mode (Chapter 2). */
  blueprint?: boolean;
  /** Read colour / metalness / roughness / emissive from the surface palette. */
  palette?: boolean;
}

const after = (source: string, chunk: string, code: string) => {
  const tag = `#include <${chunk}>`;
  if (!source.includes(tag)) throw new Error(`three.js shader chunk <${chunk}> not found`);
  return source.replace(tag, () => `${tag}\n${code}`);
};

/**
 * Patches a MeshStandard/PhysicalMaterial for use on a merged machine:
 *  - joint transforms come from the shared pivot palette (see pivot.pars.vert.glsl);
 *  - `palette` lets differently coloured surfaces share one material and draw call;
 *  - `blueprint` adds the holographic scan. Its uniforms are shared by reference,
 *    so the Director animates every patched material with a single write per frame.
 */
export function applyMachinePatch<T extends MeshStandardMaterial>(
  material: T,
  { blueprint = true, palette = false }: MachinePatch = {},
): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    const u = shader.uniforms;
    u.uPivots = pivotUniform;

    let varsV = PIVOT_PARS;
    let varsF = '';
    if (palette) {
      u.uSurfA = surfaceUniforms.uSurfA;
      u.uSurfB = surfaceUniforms.uSurfB;
      varsV += `
uniform vec4 uSurfA[${MAX_SURFACES}];
uniform vec4 uSurfB[${MAX_SURFACES}];
varying vec4 vSurfA;
varying vec4 vSurfB;`;
      varsF += 'varying vec4 vSurfA;\nvarying vec4 vSurfB;\n';
    }
    if (blueprint) {
      Object.assign(u, blueprintUniforms());
      varsV += `\n${bpParsVert}`;
      varsF += `${bpParsFrag}\n${bpFn}`;
    }

    let v = after(shader.vertexShader, 'common', varsV);
    v = after(v, 'beginnormal_vertex', 'objectNormal = pivotDirection(objectNormal);');
    v = after(
      v,
      'begin_vertex',
      `transformed = pivotPoint(transformed);${
        palette ? '\n  { int s = int(aPart.y + 0.5); vSurfA = uSurfA[s]; vSurfB = uSurfB[s]; }' : ''
      }`,
    );
    if (blueprint) v = after(v, 'project_vertex', bpVert);
    shader.vertexShader = v;

    let f = shader.fragmentShader;
    if (varsF) f = after(f, 'common', varsF);
    if (palette) {
      f = after(f, 'color_fragment', 'diffuseColor.rgb = vSurfA.rgb;');
      f = after(f, 'roughnessmap_fragment', 'roughnessFactor *= vSurfB.a;');
      f = after(f, 'metalnessmap_fragment', 'metalnessFactor = vSurfA.a;');
      f = after(f, 'emissivemap_fragment', 'totalEmissiveRadiance = vSurfB.rgb;');
    }
    if (blueprint) {
      f = after(f, 'alphahash_fragment', bpEarly);
      f = after(f, 'opaque_fragment', bpFrag);
    }
    shader.fragmentShader = f;
  };
  // Materials with the same patch share one program per base material type.
  const key = `forma-machine-${blueprint ? 'b' : ''}${palette ? 'p' : ''}`;
  material.customProgramCacheKey = () => key;
  return material;
}

const blueprintUniforms = () => ({
  uBpReveal: globalUniforms.uBpReveal,
  uBpXray: globalUniforms.uBpXray,
  uBpScanMin: globalUniforms.uBpScanMin,
  uBpScanMax: globalUniforms.uBpScanMax,
  uBpTime: globalUniforms.uBpTime,
  uBpColor: globalUniforms.uBpColor,
  uBpBase: globalUniforms.uBpBase,
  uCut: globalUniforms.uCut,
  uCutMin: globalUniforms.uCutMin,
  uCutMax: globalUniforms.uCutMax,
  uCutWaist: globalUniforms.uCutWaist,
});

/** The hologram alone, for the first frames: stands in for the painted materials. */
export function createDraftMaterial(opacity = 1): ShaderMaterial {
  return new ShaderMaterial({
    name: opacity < 1 ? 'draft-glass' : 'draft',
    vertexShader: `${PIVOT_PARS}\n${bpParsVert}\n${draftVert.replaceAll('MAX_SURFACES', String(MAX_SURFACES)).replace('BLUEPRINT_VERTEX', bpVert)}`,
    fragmentShader: `${bpParsFrag}\n${bpFn}\n${draftFrag}`,
    uniforms: { ...blueprintUniforms(), uPivots: pivotUniform, uSurfA: surfaceUniforms.uSurfA, uAlpha: { value: opacity } },
    transparent: opacity < 1,
    depthWrite: opacity === 1,
  });
}

/** Depth-only twin of the pivot transform (key-light shadow map, contact shadows). */
export function applyDepthPatch(
  material: MeshDepthMaterial,
  key: string,
  fragment?: (source: string) => string,
): MeshDepthMaterial {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uPivots = pivotUniform;
    shader.vertexShader = after(
      after(shader.vertexShader, 'common', PIVOT_PARS),
      'begin_vertex',
      'transformed = pivotPoint(transformed);',
    );
    if (fragment) shader.fragmentShader = fragment(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => `forma-depth-${key}`;
  return material;
}
