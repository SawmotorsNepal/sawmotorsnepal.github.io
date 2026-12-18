import { craneModel, FBL, type ModelId, type ProductId } from './machines';
import type { Route } from './routes';
import { tractorModel } from './tractors';
import type { Joints } from '../lib/stage';
import { grouped } from '../lib/text';
import type { AttachmentState } from '../store/useExperienceStore';

/**
 * The front page: four machines in the hero and the story of the company. Every figure is
 * read from the machine data. The story gives no year, founder or customer number, because
 * none is known; such facts would be added here.
 */

const crane = craneModel('fc21');
const backhoe = FBL;
const tractor = tractorModel('di350');
const strong = tractorModel('ace9000');

export interface HeroMachine {
  route: Route;
  name: string;
  kind: string;
  figure: string;
  /** Where it stands in the picture of its group (see GROUPS in canvas/studio/ClipRecorder.tsx). */
  place: { left: string; top: string; width: string; height: string };
}

const place = (left: number, top: number, width: number, height: number): HeroMachine['place'] => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

const perkins = backhoe.engines[0];

export const HERO: Record<'forma' | 'ace', readonly HeroMachine[]> = {
  forma: [
    { place: place(12, 3, 77, 50), route: { page: 'product', id: 'crane', model: 'fc21' }, name: crane.model, kind: 'Hydraulic crane', figure: `${crane.capacityT} tonnes` },
    { place: place(9, 54, 80, 43), route: { page: 'product', id: 'fbl' }, name: perkins.variant ?? backhoe.model, kind: 'Backhoe loader', figure: `${perkins.powerHp} HP` },
  ],
  ace: [
    { place: place(32, 3, 62, 37), route: { page: 'product', id: 'ace50', model: 'di350' }, name: tractor.name, kind: 'Utility tractor', figure: `${tractor.engine.powerHp} HP` },
    { place: place(8, 41, 88, 56), route: { page: 'product', id: 'ace98', model: 'ace9000' }, name: strong.name, kind: '4WD tractor', figure: `${strong.engine.powerHp} HP` },
  ],
};

/** A published figure that counts up when it comes into view. */
export interface StoryFigure {
  to: number;
  digits?: number;
  unit: string;
  label: string;
}

export interface StoryScene {
  id: string;
  chapter: number;
  /** One word, set as large as the screen allows, on the band that opens the chapter. */
  word?: string;
  kicker: string;
  title: string;
  text: string;
  figures: readonly StoryFigure[];
  stage: StoryStage;
  link: { route: Route; label: string };
}

/** Machine on stage, and the stretch of its own chapters that the scroll plays. */
export interface StoryStage {
  product: ProductId;
  model?: ModelId;
  from: number;
  to: number;
  /** Stretch for the camera, where it differs from the machine's. */
  camera?: readonly [from: number, to: number];
  /**
   * Joints that this scene leads itself, over its scroll from 0 to 1 (see `play` in
   * lib/stage.ts). The words stand still from about 0.21 to 0.82, so the action happens there.
   * In every scene something has to move, also while nobody scrolls.
   */
  joints?: Joints;
  /** Options fitted for the story. */
  fitted?: Partial<AttachmentState>;
}

const at = tractorModel('di350');
/** How far the crane raises its boom in the first scene, in degrees. The camera leaves room for it. */
export const BOOM_UP = 24;
/** The detachable magnet light of the leaflet's options, turning on the cab roof. */
const BEACON: Partial<AttachmentState> = { beacon: true };

export const STORY: readonly StoryScene[] = [
  {
    id: 'reason',
    chapter: 1,
    kicker: 'The reason',
    title: 'Some work is too heavy to do by hand',
    text: 'Loads carried on shoulders. Trenches dug with shovels. Days lost waiting for a machine. SAW Motors was set up to make construction work easier, faster and safer.',
    figures: [],
    // The crane arrives, stops, raises its boom and lets the hook down for a load.
    stage: {
      product: 'crane',
      model: 'fc21',
      from: 0.58,
      to: 0.92,
      joints: {
        speed: [[0.4, 1.5], [0.52, 0]],
        luff: [[0.46, -7], [0.88, BOOM_UP]],
        rope: [[0.56, 0.9], [0.94, 2.6]],
        sway: [[0.4, 1.4], [0.8, 2.2]],
      },
    },
    link: { route: { page: 'brand', brand: 'forma' }, label: 'See the FORMA machines' },
  },
  {
    id: 'easier',
    chapter: 2,
    word: 'Easier',
    kicker: 'Easier',
    title: `One operator, ${crane.capacityT} tonnes`,
    text: `The FC-21 lifts up to ${crane.capacityT} tonnes at ${crane.loadCharts[0].points[0].reachM} m, and raises its boom from −${Math.abs(crane.boom.luffing!.minDeg)}° to +${crane.boom.luffing!.maxDeg}°.`,
    figures: [
      { to: crane.capacityT, unit: 'tonnes', label: 'Lifting capacity' },
      { to: crane.boom.variants[0].tipHeightM, digits: 1, unit: 'm', label: 'Boom height' },
    ],
    stage: { product: 'crane', model: 'fc21', from: 2.05, to: 2.9, joints: { sway: [[0, 1.6]] } },
    link: { route: { page: 'product', id: 'crane', model: 'fc21' }, label: 'See the FC-21' },
  },
  {
    id: 'faster',
    chapter: 3,
    word: 'Faster',
    kicker: 'Faster',
    title: 'Dig, load, drive on',
    text: `The FBL 100 digs ${backhoe.dipper.standard.maxDigDepthM} m deep at one end, loads ${backhoe.loader.bucketCapacityM3} cu.m at the other, and drives to the next site at up to ${backhoe.maxSpeedKmh} km/h.`,
    figures: [
      { to: backhoe.dipper.standard.maxDigDepthM, digits: 2, unit: 'm', label: 'Digging depth' },
      { to: backhoe.maxSpeedKmh, unit: 'km/h', label: 'Top speed' },
    ],
    stage: { product: 'fbl', from: 2.06, to: 2.93, fitted: BEACON },
    link: { route: { page: 'product', id: 'fbl' }, label: 'See the FBL 96 / 100' },
  },
  {
    id: 'safer',
    chapter: 4,
    word: 'Safer',
    kicker: 'Safer',
    title: 'Protection around the operator',
    text: 'A ROPS and FOPS cab, wet disc brakes, and stabilizer legs that hold the machine while it digs.',
    figures: [
      { to: backhoe.dimensions.cabHeightM, digits: 1, unit: 'm', label: 'To the top of the cab' },
      { to: backhoe.operatingWeightKg, unit: 'kg', label: 'Operating weight' },
    ],
    // The legs go down, the arm swings out and slides along the rear frame. The camera stays
    // behind the machine: its flight into the cab would carry the arm across the words.
    stage: { product: 'fbl', from: 3.5, to: 3.93, camera: [3.62, 3.93], fitted: BEACON },
    link: { route: { page: 'product', id: 'fbl' }, label: 'See the FBL 96 / 100' },
  },
  {
    id: 'farm',
    chapter: 5,
    word: 'On the farm',
    kicker: 'On the farm',
    title: 'The same help in the field',
    text: `The ${at.name} lifts ${grouped(at.hydraulics.liftKg![0])} kg at the rear and drives implements from its PTO at ${at.pto.rpm} rpm.`,
    figures: [
      { to: at.hydraulics.liftKg![0], unit: 'kg', label: 'Lift at the hitch' },
      { to: at.pto.rpm, unit: 'rpm', label: 'PTO speed' },
    ],
    // The tractor lifts its implement, drives out, lets it down and works with the PTO running.
    stage: {
      product: 'ace50',
      model: 'di350',
      from: 2.05,
      to: 2.92,
      joints: {
        hitch: [[0.04, 0], [0.22, 1], [0.4, 1], [0.54, 0], [0.62, 0], [0.67, 0.09], [0.73, 0.01], [0.79, 0.07], [0.85, 0]],
        pto: [[0.5, 0], [0.58, 1]],
        speed: [[0.04, 0.8], [0.22, 1.5], [0.42, 1.5], [0.56, 1]],
        roll: [[0, 0]],
      },
    },
    link: { route: { page: 'brand', brand: 'ace' }, label: 'See the ACE tractors' },
  },
];

/** Chapter 6: after the sale. */
export const AFTER = {
  chapter: 6,
  kicker: 'After the sale',
  title: 'We stay with the machine',
  text: 'A machine earns its keep only while it runs. SAW Motors sells, services, repairs and rents out machines in Nepal, and supplies their spare parts.',
};
