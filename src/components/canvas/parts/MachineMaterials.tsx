import {
  Color,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Material,
} from 'three';
import { applyMachinePatch, createDraftMaterial, createEngineFlowMaterial, createEngineGlowMaterial, createHydraulicMaterial } from '../../../shaders/materials';
import {
  CIRCUIT_IDS,
  CIRCUIT_INDEX,
  ENGINE_GLOWS,
  ENGINE_LINES,
  GLOW_INDEX,
  LINE_INDEX,
  MAX_SURFACES,
  surfaceUniforms,
  type CircuitId,
  type EngineGlow,
  type EngineLine,
} from '../../../shaders/uniforms';
import { LOGO } from '../../../brand/logo';
import type { CraneModelId, FormaId } from '../../../data/machines';
import { checkerPlateBump, hazardStripeTexture } from './textures';

/**
 * FORMA fleet palette (matched to the brochures):
 *   paint      the machine's own body colour, powder-coat + light clearcoat (see LIVERIES)
 *   rim        wheel discs: painted on most machines, silver on the backhoe
 *   drum       worn rolling steel (compactor drum)
 *   graphite   dark charcoal frame / chassis / under-body
 *   blackGloss painted black (telescoping boom sections, boom head, hook block, buckets)
 *   trim       matte black (cab frame, rubber trims, lamp housings)
 *   interior   the same black inside a cab: seat, wheel, dashboard. The roof keeps the studio's
 *              light out, so it glows a little, as if a dome light were on
 *   steel      brushed steel (pins, sheaves, winch hardware, cutting edges)
 *   chrome     hard-chromed piston rods
 *   zinc       yellow-plated wheel nuts (tractors)
 *   pearl      silver-white lamp frame (tractors)
 *   rubber     tyres
 *   glass      tinted, reflective ROPS glazing
 *   chevron    white with black hazard stripes
 *   checker    charcoal diamond tread-plate (decks, steps)
 *   lamp / tailLight / reflector / beacon   emissive lighting
 *   engine*    cast iron, aluminium, steel and black parts inside the engine bay. They
 *              have their own material because the hood cutaway must not dissolve them,
 *              and they are only drawn while the bay is open.
 *
 * Rigs assign these like ordinary materials. The plain-coloured ones are only
 * SWATCHES: <RigBatch> merges every mesh that shares a `target` into one draw call
 * and the shader looks the colour up by surface index.
 */

/** How <RigBatch> merges a mesh that uses this material (stored in `userData.batch`). */
export interface BatchInfo {
  /** The material that actually renders. Meshes with the same target are merged. */
  target: Material;
  /** Index into the surface palette. */
  surface: number;
  /** Hydraulic circuit, engine line or engine glow index. */
  circuit: number;
  /** False for parts that are hidden under a panel: they neither cast nor receive. */
  shadows: boolean;
  /** Vertex attributes the target needs besides position and normal. */
  attributes: readonly ('uv' | 'aDist')[];
}

export const batchInfo = (m: Material): BatchInfo | undefined => m.userData.batch as BatchInfo | undefined;

export function makeBatchable(
  material: Material,
  attributes: BatchInfo['attributes'] = [],
  { target = material, surface = 0, circuit = 0, shadows = true }: Partial<BatchInfo> = {},
): Material {
  material.userData.batch = { target, surface, circuit, shadows, attributes } satisfies BatchInfo;
  return material;
}

export const FORMA_ORANGE = LOGO.orange;

interface Livery {
  paint: string;
  rim: { color: string; metalness: number; roughness: number };
}

export type LiveryId = CraneModelId | Exclude<FormaId, 'crane'> | 'aceBlue' | 'aceOrange';

/** Body colours sampled from the leaflet photos. One machine is on stage at a time. */
export const LIVERIES: Readonly<Record<LiveryId, Livery>> = {
  fc15: { paint: '#f1f2e0', rim: { color: '#f1f2e0', metalness: 0.02, roughness: 0.3 } },
  fe150: { paint: '#f2f2ea', rim: { color: '#e3e5e4', metalness: 0.25, roughness: 0.34 } },
  fc21: { paint: '#f4f2e8', rim: { color: '#f4f2e8', metalness: 0.02, roughness: 0.3 } },
  fe210: { paint: '#f2f3ec', rim: { color: '#c9cccd', metalness: 0.5, roughness: 0.36 } },
  fex360: { paint: '#f1f0e8', rim: { color: '#c6c9ca', metalness: 0.5, roughness: 0.36 } },
  fe250: { paint: '#f3f1e7', rim: { color: '#f3f1e7', metalness: 0.02, roughness: 0.3 } },
  fe300: { paint: '#f5f4ee', rim: { color: '#eeeeea', metalness: 0.05, roughness: 0.32 } },
  fetc: { paint: '#f2f1ea', rim: { color: '#c4c7c8', metalness: 0.5, roughness: 0.36 } },
  fbl: { paint: '#ebe3ce', rim: { color: '#b4b7b8', metalness: 0.55, roughness: 0.36 } },
  fsd: { paint: '#f5f5f3', rim: { color: '#f5f5f3', metalness: 0.02, roughness: 0.3 } },
  aceBlue: { paint: '#1c78cf', rim: { color: '#c3c6c7', metalness: 0.5, roughness: 0.38 } },
  aceOrange: { paint: '#ee4f16', rim: { color: '#ee4f16', metalness: 0.02, roughness: 0.32 } },
};

interface Surface {
  color: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
}

const STANDARD = {
  graphite: { color: '#2a2e33', metalness: 0.3, roughness: 0.52 },
  trim: { color: '#15171a', metalness: 0.1, roughness: 0.62 },
  interior: { color: '#1b1e22', metalness: 0.05, roughness: 0.72, emissive: '#3b4147', emissiveIntensity: 0.46 },
  steel: { color: '#a3a9b1', metalness: 0.92, roughness: 0.34 },
  chrome: { color: '#f1f4f8', metalness: 1, roughness: 0.06 },
  zinc: { color: '#c39a45', metalness: 0.85, roughness: 0.36 },
  pearl: { color: '#dcdad3', metalness: 0.22, roughness: 0.34 },
  rubber: { color: '#1f2022', metalness: 0, roughness: 0.86 },
  drum: { color: '#34322f', metalness: 0.62, roughness: 0.4 },
  lamp: { color: '#f6f3ea', metalness: 0, roughness: 0.2, emissive: '#fff4dc', emissiveIntensity: 2.6 },
  tailLight: { color: '#7a0a0a', metalness: 0, roughness: 0.25, emissive: '#ff2a1a', emissiveIntensity: 1.6 },
  reflector: { color: '#b35a00', metalness: 0, roughness: 0.3, emissive: '#ff8a00', emissiveIntensity: 0.9 },
  beacon: { color: '#ff9a1a', metalness: 0, roughness: 0.25, emissive: '#ff8000', emissiveIntensity: 3.2 },
} satisfies Record<string, Surface>;

/** Engine bay (lit without shadows, so slightly brighter than life). */
const ENGINE = {
  engineIron: { color: '#4a5159', metalness: 0.55, roughness: 0.5 },
  engineAlloy: { color: '#b9c0c7', metalness: 0.85, roughness: 0.34 },
  engineBlack: { color: '#17191c', metalness: 0.2, roughness: 0.55 },
} satisfies Record<string, Surface>;

/** Clear-coated paints. */
const COATED = {
  paint: { color: LIVERIES.fc15.paint, metalness: 0.02, roughness: 0.3 },
  rim: { ...LIVERIES.fc15.rim },
  blackGloss: { color: '#1c1f23', metalness: 0.2, roughness: 0.31 },
} satisfies Record<string, Surface>;

type SurfaceName = keyof typeof STANDARD | keyof typeof COATED | keyof typeof ENGINE;

export type MachineMaterials = Record<SurfaceName | 'glass' | 'chevron' | 'checker', Material> & {
  hydraulic: Record<CircuitId, { hose: Material; sleeve: Material }>;
  /** Everything that flows in the engine bay. */
  flow: Record<EngineLine, Material>;
  /** Glass skins and burning charges in the engine bay. */
  glow: Record<EngineGlow, Material>;
};

function createMachineMaterials() {
  // ── render targets ─────────────────────────────────────────────────────────
  const standard = applyMachinePatch(new MeshStandardMaterial({ name: 'machine-standard', metalness: 1, roughness: 1 }), {
    palette: true,
  });
  const coated = applyMachinePatch(
    new MeshPhysicalMaterial({
      name: 'machine-coated',
      metalness: 1,
      roughness: 1,
      clearcoat: 0.57,
      clearcoatRoughness: 0.2,
    }),
    { palette: true },
  );
  const glass = applyMachinePatch(
    new MeshPhysicalMaterial({
      name: 'tinted-glass',
      color: '#2a3a44',
      metalness: 0.25,
      roughness: 0.04,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
    }),
  );
  const chevron = applyMachinePatch(
    new MeshStandardMaterial({ name: 'hazard-chevron', map: hazardStripeTexture(), metalness: 0.02, roughness: 0.34 }),
  );
  const checker = applyMachinePatch(
    new MeshStandardMaterial({
      name: 'checker-plate',
      color: '#1d2024',
      metalness: 0.28,
      roughness: 0.58,
      bumpMap: checkerPlateBump(),
      bumpScale: 1.6,
    }),
  );
  const hose = createHydraulicMaterial('hose');
  const sleeve = createHydraulicMaterial('sleeve');
  const engine = applyMachinePatch(new MeshStandardMaterial({ name: 'engine-parts', metalness: 1, roughness: 1 }), {
    blueprint: false,
    palette: true,
  });
  const flowing = createEngineFlowMaterial();
  const glowing = createEngineGlowMaterial();
  const draft = createDraftMaterial();

  // ── plain-coloured swatches → palette entries ──────────────────────────────
  const A = surfaceUniforms.uSurfA.value;
  const B = surfaceUniforms.uSurfB.value;
  const c = new Color();
  let next = 0;
  const slots = new Map<string, number>();
  const swatches = <K extends string>(defs: Record<K, Surface>, target: Material, attributes: BatchInfo['attributes'], shadows = true) =>
    Object.fromEntries(
      (Object.entries(defs) as [K, Surface][]).map(([name, s]) => {
        const i = next++;
        slots.set(name, i);
        if (i >= MAX_SURFACES) throw new Error('Surface palette is full — raise MAX_SURFACES');
        c.set(s.color).toArray(A, i * 4);
        A[i * 4 + 3] = s.metalness;
        c.set(s.emissive ?? '#000000').multiplyScalar(s.emissiveIntensity ?? 0).toArray(B, i * 4);
        B[i * 4 + 3] = s.roughness;
        return [name, makeBatchable(new MeshBasicMaterial({ name, color: s.color }), attributes, { target, surface: i, shadows })];
      }),
    ) as Record<K, Material>;

  const hydraulic = Object.fromEntries(
    CIRCUIT_IDS.map((id) => {
      const circuit = CIRCUIT_INDEX[id];
      return [
        id,
        {
          hose: makeBatchable(new MeshBasicMaterial({ name: `hose-${id}` }), ['aDist'], { target: hose, circuit }),
          sleeve: makeBatchable(new MeshBasicMaterial({ name: `sleeve-${id}` }), ['aDist'], { target: sleeve, circuit }),
        },
      ];
    }),
  ) as MachineMaterials['hydraulic'];

  const perId = <K extends string>(prefix: string, ids: readonly K[], index: Record<K, number>, target: Material, attributes: BatchInfo['attributes']) =>
    Object.fromEntries(
      ids.map((id) => [id, makeBatchable(new MeshBasicMaterial({ name: `${prefix}-${id}` }), attributes, { target, circuit: index[id], shadows: false })]),
    ) as Record<K, Material>;

  const mats: MachineMaterials = {
    ...swatches(STANDARD, standard, []),
    ...swatches(ENGINE, engine, [], false),
    ...swatches(COATED, coated, []),
    glass: makeBatchable(glass),
    chevron: makeBatchable(chevron, ['uv']),
    checker: makeBatchable(checker, ['uv']),
    hydraulic,
    flow: perId('flow', ENGINE_LINES, LINE_INDEX, flowing, ['uv', 'aDist']),
    glow: perId('glow', ENGINE_GLOWS, GLOW_INDEX, glowing, []),
  };
  return {
    mats,
    slots,
    engineBay: [engine, flowing, glowing] as Material[],
    oil: [hose, sleeve] as Material[],
    painted: [standard, coated, glass, chevron, checker] as Material[],
    later: [hose, sleeve, engine, flowing, glowing] as Material[],
    drafts: new Map<Material, Material>([[standard, draft], [coated, draft], [chevron, draft], [checker, draft], [glass, createDraftMaterial(glass.opacity)]]),
  };
}

let bundle: ReturnType<typeof createMachineMaterials> | null = null;
const get = () => (bundle ??= createMachineMaterials());

/**
 * One material set for the whole app, shared by all machines and never
 * disposed: a product switch reuses the compiled shaders instead of rebuilding them.
 */
export const useMats = (): MachineMaterials => get().mats;

/** Paint the machine on stage. The colours are uniforms, so nothing is recompiled. */
export function setLivery(id: LiveryId): void {
  const { slots } = get();
  const { paint, rim } = LIVERIES[id];
  const c = new Color();
  const write = (name: string, color: string, metalness: number, roughness: number) => {
    const o = slots.get(name)! * 4;
    c.set(color).toArray(surfaceUniforms.uSurfA.value, o);
    surfaceUniforms.uSurfA.value[o + 3] = metalness;
    surfaceUniforms.uSurfB.value[o + 3] = roughness;
  };
  write('paint', paint, COATED.paint.metalness, COATED.paint.roughness);
  write('rim', rim.color, rim.metalness, rim.roughness);
}

/** Chapter 2 x-ray: draw the oil lines over the body instead of behind it. */
export function setHydraulicsXray(on: boolean): void {
  for (const m of get().oil) m.depthTest = !on;
}

/** The engine is only drawn while the hood is open (called once per frame). */
export function setEngineBayVisible(visible: boolean): void {
  for (const m of get().engineBay) m.visible = visible;
}

/** Hologram stand-in for a painted material, or the material itself if it has none. */
export const draftOf = (m: Material): Material => get().drafts.get(m) ?? m;

/** Materials with the full lighting (compiled behind the hologram), and all the others. */
export const paintedMaterials = (): readonly Material[] => get().painted;
export const otherMaterials = (): readonly Material[] => get().later;
