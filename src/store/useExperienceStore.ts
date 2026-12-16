import { create } from 'zustand';
import type { Scene } from '../data/engineScenes';
import type { Stroke } from '../lib/engineCycle';
import { MACHINES, type CompactorModel, type DipperMode, type DrumType, type ProductId } from '../data/machines';
import { LANDING, parsePath, type Route } from '../data/routes';
import type { BrandId } from '../data/brands';
import { driveFor, tractorModel, type DriveType, type TractorModelId } from '../data/tractors';
import { play, stage } from '../lib/stage';

/**
 * Two kinds of state live here, deliberately separated:
 *
 * 1. `useExperienceStore` (Zustand, reactive) — low-frequency UI state that React
 *    should re-render for: active product, active chapter, toggles, reset token.
 *    Changes at most a few times per second.
 *
 * 2. `transient` (plain mutable object, NOT reactive) — per-frame values written by
 *    the GSAP ScrollTrigger controller and the R3F frame loop (scroll progress,
 *    damped kinematics, telemetry). Reading/writing it never triggers React work,
 *    which is what keeps 60 fps while scrolling. Consumers read it inside
 *    `useFrame` or the `gsap.ticker`.
 */

export type ChapterIndex = 1 | 2 | 3 | 4 | 5 | 6;
export const CHAPTER_COUNT = 6;

export type CraneHookTool = 'none' | 'manBasket' | 'fork' | 'ram';
export type LoaderTool = 'standard' | 'forks' | 'sixInOne';
export type BackhoeTool = 'standard' | 'bucket009' | 'bucket012' | 'bucket030' | 'rockBreaker';
export type RegionId = 'asia' | 'africa' | 'cis' | 'latam' | 'mideast';

export interface AttachmentState {
  // Cranes
  flyJib: boolean;
  hookTool: CraneHookTool;
  /** Fixed beacon on the cranes, detachable magnet light on the backhoe. */
  beacon: boolean;
  // Backhoe loader
  loaderTool: LoaderTool;
  backhoeTool: BackhoeTool;
  quickCoupler: boolean;
  sunVisor: boolean;
  heavyDutyTyres: boolean;
  acCabin: boolean;
  telematics: boolean;
  // Soil compactor
  closedCab: boolean;
  // Tractors: null = as the leaflet delivers the model
  frontWeights: boolean | null;
  rearWeights: boolean | null;
  trailerHitch: boolean | null;
  ropsBar: boolean;
}

/** Chapter 1 initial attachment state — every optional item off / standard. */
export const DEFAULT_ATTACHMENTS: Readonly<AttachmentState> = Object.freeze({
  flyJib: false,
  hookTool: 'none',
  beacon: false,
  loaderTool: 'standard',
  backhoeTool: 'standard',
  quickCoupler: false,
  sunVisor: false,
  heavyDutyTyres: false,
  acCabin: false,
  telematics: false,
  closedCab: false,
  frontWeights: null,
  rearWeights: null,
  trailerHitch: null,
  ropsBar: false,
});

function defaultBoomVariant(id: ProductId): string {
  const m = MACHINES[id];
  return m.kind === 'crane' ? m.boom.variants[0].id : '';
}

/** Tractors open with four driven wheels, as on the covers. SAW Motors sells the DI 350 NG as 2WD. */
const firstDrive = (model: TractorModelId): DriveType => driveFor(tractorModel(model), model === 'di350' ? '2wd' : '4wd');
const firstModel = (id: ProductId): TractorModelId => {
  const m = MACHINES[id];
  return m.kind === 'tractor' ? m.models[0].id : 'di350';
};

export interface ExperienceState {
  /** Front page, or the machine document (landing screen and six chapters). */
  page: 'home' | 'machine';
  /** Where the machine document opens: a brand's landing screen or the start of Chapter 1. */
  openAt: 'intro' | 'chapter';
  activeProduct: ProductId;
  activeChapter: ChapterIndex;
  /** Which of Chapter 2's scenes is on stage (null in the other chapters). */
  scene: Scene | null;
  /** Incremented on EVERY product selection (even re-selecting the same machine). */
  resetToken: number;
  boomVariantId: string;
  dipper: DipperMode;
  compactorModel: CompactorModel;
  drum: DrumType;
  tractor: TractorModelId;
  drive: DriveType;
  attachments: AttachmentState;
  selectedRegion: RegionId | null;
  reducedMotion: boolean;
  /** The engine bay is hidden until Chapter 2, so it is built after the machine is on screen. */
  engineBuilt: boolean;

  /** A product click. Tractor classes hold several models, so `model` can pick one. */
  selectProduct: (id: ProductId, model?: TractorModelId) => void;
  showBrand: (brand: BrandId) => void;
  showHome: () => void;
  /** Front page story: another machine on stage, with its options, without leaving the page. */
  stageMachine: (id: ProductId, model?: TractorModelId, fitted?: Partial<AttachmentState>) => void;
  /** Model and drive switch inside a chapter; the story stays where it is. */
  setTractor: (model: TractorModelId, drive: DriveType) => void;
  setActiveChapter: (c: ChapterIndex, scene?: Scene | null) => void;
  setBoomVariant: (id: string) => void;
  setDipper: (v: DipperMode) => void;
  setCompactorModel: (v: CompactorModel) => void;
  setDrum: (v: DrumType) => void;
  setAttachment: <K extends keyof AttachmentState>(key: K, value: AttachmentState[K]) => void;
  setSelectedRegion: (r: RegionId | null) => void;
  buildEngine: () => void;
}

/** Everything about a machine goes back to its Chapter 1 state in one update. */
const freshMachine = (id: ProductId, model: TractorModelId = firstModel(id)) => ({
  activeProduct: id,
  activeChapter: 1 as ChapterIndex,
  scene: null,
  boomVariantId: defaultBoomVariant(id),
  dipper: 'standard' as const,
  compactorModel: 'fsd115' as const,
  drum: 'std' as const,
  tractor: model,
  drive: firstDrive(model),
  attachments: { ...DEFAULT_ATTACHMENTS },
});

/** The machine whose story opens the front page. */
export const HOME_MACHINE: ProductId = 'fc21';

/** State that shows an address. Also the first state of the prerendered page. */
export function stateFor(r: Route): Partial<ExperienceState> {
  switch (r.page) {
    case 'home':
      return { page: 'home', openAt: 'intro', ...freshMachine(HOME_MACHINE) };
    case 'brand':
      return { page: 'machine', openAt: 'intro', ...freshMachine(LANDING[r.brand]) };
    case 'product':
      return { page: 'machine', openAt: 'chapter', ...freshMachine(r.id, r.model) };
  }
}

const start = parsePath(typeof location === 'undefined' ? '/' : location.pathname);

export const useExperienceStore = create<ExperienceState>()((set) => ({
  page: 'home',
  openAt: 'intro',
  ...freshMachine(HOME_MACHINE),
  ...stateFor(start),
  resetToken: 0,
  selectedRegion: null,
  engineBuilt: false,
  reducedMotion:
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,

  /**
   * CORE UX RULE — a product click always starts at Chapter 1.
   * State half of the reset: product, chapter, kinematic toggles and attachments go
   * back to Chapter 1's initial values in ONE atomic update. The scroll/camera/rig
   * half is performed by <ScrollController/> + the R3F Director, keyed on `resetToken`.
   */
  selectProduct: (id, model) => {
    // Mark the frame loop for a hard snap *before* React commits, so the very next
    // rendered frame uses Chapter-1 values with zero damping carry-over.
    requestTransientReset();
    set((s) => ({
      page: 'machine',
      openAt: 'chapter',
      ...freshMachine(id, model),
      resetToken: s.resetToken + 1,
      engineBuilt: s.engineBuilt && s.activeProduct === id,
    }));
  },
  showBrand: (brand) => {
    requestTransientReset(-1);
    set((s) => ({ ...stateFor({ page: 'brand', brand }), resetToken: s.resetToken + 1, engineBuilt: s.engineBuilt && s.activeProduct === LANDING[brand] }));
  },
  showHome: () => {
    requestTransientReset(-1);
    set((s) => ({ ...stateFor({ page: 'home' }), resetToken: s.resetToken + 1, engineBuilt: s.engineBuilt && s.activeProduct === HOME_MACHINE }));
  },
  stageMachine: (id, model, fitted) =>
    set((s) => {
      if (s.activeProduct === id && (!model || s.tractor === model)) return s;
      transient.resetRequested = true;
      return { ...freshMachine(id, model), attachments: { ...DEFAULT_ATTACHMENTS, ...fitted }, engineBuilt: false };
    }),
  setTractor: (model, drive) => set((s) => ({ tractor: model, drive: driveFor(tractorModel(model), drive), attachments: s.tractor === model ? s.attachments : { ...DEFAULT_ATTACHMENTS } })),

  setActiveChapter: (c, scene = null) => set((s) => (s.activeChapter === c && s.scene === scene ? s : { activeChapter: c, scene })),
  setBoomVariant: (boomVariantId) => set({ boomVariantId }),
  setDipper: (dipper) => set({ dipper }),
  setCompactorModel: (compactorModel) => set({ compactorModel }),
  setDrum: (drum) => set({ drum }),
  setAttachment: (key, value) =>
    set((s) => ({ attachments: { ...s.attachments, [key]: value } })),
  setSelectedRegion: (selectedRegion) => set({ selectedRegion }),
  buildEngine: () => set((s) => (s.engineBuilt ? s : { engineBuilt: true })),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Transient (non-reactive) per-frame state
// ─────────────────────────────────────────────────────────────────────────────

/** Live values published by the active rig for the HUD (read by gsap.ticker). */
export interface Telemetry {
  // shared
  pressurePct: number; // simulated circuit load, 0..100
  flowDir: number; // -1 retract · 0 hold · +1 extend
  steerDeg: number;
  supportPct: number; // outriggers / stabilizers deployment 0..100
  speedKmh: number; // simulated travel speed during the drivetrain chapter
  engineSpeedPct: number; // simulated engine speed, share of rated speed 0..100
  strokes: Stroke[]; // stroke of each cylinder in the running engine
  coolantHeatPct: number; // simulated engine warm-up 0..100
  thermostatPct: number; // simulated thermostat opening 0..100
  // crane
  luffDeg: number;
  boomLengthM: number;
  radiusM: number;
  tipHeightM: number;
  hookHeightM: number;
  swlT: number; // NaN when outside the published chart
  swlRow: number; // index into the active load chart (-1 outside)
  // backhoe
  loaderPinHeightM: number;
  loaderBucketDeg: number;
  tipReachM: number;
  tipElevationM: number; // negative = below ground (dig depth)
  slewDeg: number;
  kingPostM: number; // position along the rear frame, 0 … published travel
  dipperExtPct: number;
  pressureBar: number;
  digPhase: number; // index into DIG_PHASES
  // compactor
  compactPhase: number; // index into COMPACT_PHASES
  vibration: 'off' | 'low' | 'high';
  oscillationDeg: number;
  // tractor
  hitchPhase: number; // index into HITCH_PHASES
  hitchPct: number; // linkage position, 0 down … 100 up
  ptoOn: boolean;
}

export const createTelemetry = (): Telemetry => ({
  pressurePct: 0,
  flowDir: 0,
  steerDeg: 0,
  supportPct: 0,
  speedKmh: 0,
  engineSpeedPct: 0,
  strokes: [0, 1, 3, 2],
  coolantHeatPct: 0,
  thermostatPct: 0,
  luffDeg: -7,
  boomLengthM: 0,
  radiusM: 0,
  tipHeightM: 0,
  hookHeightM: 0,
  swlT: Number.NaN,
  swlRow: -1,
  loaderPinHeightM: 0,
  loaderBucketDeg: 0,
  tipReachM: 0,
  tipElevationM: 0,
  slewDeg: 0,
  kingPostM: 0,
  dipperExtPct: 0,
  pressureBar: 0,
  digPhase: 0,
  compactPhase: -1,
  vibration: 'off',
  oscillationDeg: 0,
  hitchPhase: -1,
  hitchPct: 0,
  ptoOn: false,
});

export const transient = {
  /**
   * Continuous chapter coordinate written by the ScrollTrigger controller.
   *   -1 … 0  intro hero (machine held at Chapter 1's initial state)
   *    0 … 6  chapters; chapter k spans [k-1, k). cf === 0 is "start of Chapter 1".
   */
  cf: 0,
  chapter: 1 as ChapterIndex,
  /** Set by a product click; consumed by the Director at the start of the next frame. */
  resetRequested: true,
  /** True for exactly one frame after a reset — every damped system must snap. */
  snapThisFrame: true,
  pointer: { x: 0, y: 0 },
  telemetry: createTelemetry(),
};

/** @param cf 0 = exact start of Chapter 1, −1 = landing screen. */
export function requestTransientReset(cf = 0): void {
  transient.cf = cf;
  transient.chapter = 1;
  transient.resetRequested = true;
  // Whatever the front page was playing ends here: the chapters lead every joint again.
  play.joints = null;
  stage.cameraCf = null;
  Object.assign(transient.telemetry, createTelemetry());
}
