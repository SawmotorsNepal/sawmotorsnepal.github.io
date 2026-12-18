import { BOOM_UP } from '../../data/homeStory';
import { craneModel, getBoomVariant, MACHINES, type CraneModelId, type CraneSpec, type ProductId } from '../../data/machines';
import { boomLength, boomTip, calibrateBoom, FLY_JIB } from '../../lib/kinematics';
import { DEG, lerp, sampleScalar, smoothstep, type ScalarTrack, type Vec3Track } from '../../lib/tracks';
import { tractorModel, type DriveType, type TractorModelId } from '../../data/tractors';
import type { AttachmentState, CraneHookTool } from '../../store/useExperienceStore';
import { BLOCK } from './engine/enginePipes';
import { craneTracks } from './machines/crane/craneChoreography';
import { craneFrame } from './machines/crane/craneLayout';
import { implementWidth } from './machines/tractor/TractorImplements';
import { tractorLayout } from './machines/tractor/tractorLayout';
import { turning } from './machines/tractor/turning';
import { TRUCK_TRACKS } from './machines/truck/truckChoreography';
import { boomHead, boomLengthAt, ENGINE, JIB, stageX, TRUCK } from './machines/truck/truckLayout';

type Point3 = readonly [x: number, y: number, z: number];

/** Optional equipment that makes the machine longer. CameraRig eases it, so the frame glides. */
export interface Gear {
  /** 0 … 1: fly jib fitted. */
  jib: number;
  /** Metres that the tool on the hook, or the forks on the loader, stick out. */
  tool: number;
  /** Truck crane: length of the fitted lattice jib in metres, and its angle to the boom in degrees. */
  lattice: number;
  latticeDeg: number;
}
const HOOK_TOOL_REACH: Record<CraneHookTool, number> = { none: 0, manBasket: 0.6, fork: 1.4, ram: 2 };

export const gearOf = (a: AttachmentState): Gear => ({
  jib: a.flyJib ? 1 : 0,
  tool: a.loaderTool === 'forks' ? 0.95 : HOOK_TOOL_REACH[a.hookTool],
  lattice: a.latticeJib === 'none' ? 0 : JIB[a.latticeJib],
  latticeDeg: a.jibOffset,
});

/**
 * Something that has to be in full view. While a subject is on, the camera keeps its
 * direction from the tracks but chooses the distance and the image centre so that all its
 * points fill the area the interface leaves free (see CameraRig and lib/freeArea.ts).
 */
export interface Subject {
  /**
   * Fades in from a to b, holds until c, fades out until d (chapter coordinate). Where one
   * subject follows another, the first fades out exactly while the second fades in; a gap
   * would leave the camera to its path, and the machine could leave the picture.
   */
  window: readonly [a: number, b: number, c: number, d: number];
  points: readonly Point3[] | ((gear: Gear, cf: number) => readonly Point3[]);
  /** Extra distance at the start and at the end of the window: the shot keeps breathing. */
  room?: readonly [from: number, to: number];
  /** Share, 0 … 1, by which it may run behind the instrument cluster, while the scene leaves that corner empty. */
  underHud?: (cf: number) => number;
  /** Landing screen: fills the space its lettering leaves (measureIntroAreas). */
  intro?: boolean;
}

/** The landing screen hands over to Chapter 1 while the page scrolls between them. */
const INTRO: Subject['window'] = [-1.2, -1.1, -0.7, 0];

export interface CameraShots {
  pos: Vec3Track;
  target: Vec3Track;
  fov: ScalarTrack;
  subjects: readonly Subject[];
  /**
   * Portrait screens are narrow, so the camera backs away to fit the machine's length.
   * 1 = the standard distance, less = closer (the engine bay is short), more = further.
   */
  portraitDolly: ScalarTrack;
}

/**
 * Camera choreography per product. Each chapter has a "start" and "drift" key so
 * the camera glides inside a chapter and re-frames during the overlay hand-over.
 * cf = 0 is the Chapter-1 low-angle hero shot — the reset target.
 */
export function buildCameraShots(product: ProductId, fitted: { variantId: string; crane: CraneModelId; tractor: TractorModelId; drive: DriveType; /** Front page: no close-ups that cut the machine off, and room for what it does there. */ whole?: boolean }, aspect: number): CameraShots {
  const m = MACHINES[product];
  switch (m.kind) {
    case 'crane':
      return craneShots(craneModel(fitted.crane), fitted.variantId, aspect, fitted.whole);
    case 'truck':
      return truckShots(aspect);
    case 'backhoe':
      return backhoeShots(aspect, fitted.whole);
    case 'compactor':
      return compactorShots(aspect);
    case 'tractor': {
      const model = m.models.find((v) => v.id === fitted.tractor) ?? tractorModel(m.models[0].id);
      return tractorShots(tractorLayout(model, fitted.drive), aspect);
    }
  }
}

/**
 * Fit a world-space box (in the XY working plane) into the free area to the right
 * of the chapter panel. With CameraRig's view offset the look-at target appears
 * at 62 % of the width; the box is placed in the 40 %–96 % band and 80 % of the
 * height. `side` = +1 camera on +Z (screen-right = +X), −1 camera on −Z.
 */
function frameBox(
  box: { x0: number; x1: number; y0: number; y1: number },
  aspect: number,
  side: 1 | -1,
  fovDeg: number,
  elev = 0.1,
) {
  // Portrait screens have no panel beside the machine: centre the box instead.
  const shift = aspect < 1 ? 0 : 0.12;
  const a = Math.max(aspect, 1.3);
  const t = Math.tan((fovDeg * Math.PI) / 360);
  const wc = Math.abs(box.x1 - box.x0);
  const hc = box.y1 - box.y0;
  const dist = Math.max((0.893 * wc) / (t * a), hc / (1.6 * t));
  const hw = dist * t * a;
  const midX = (box.x0 + box.x1) / 2;
  const midY = (box.y0 + box.y1) / 2;
  const tx = midX - side * shift * hw;
  return { pos: [tx, midY + dist * elev, side * dist] as const, target: [tx, midY, 0] as const, dist };
}

/** Corners of a box, both sides. */
const boxPoints = (x0: number, x1: number, y0: number, y1: number, z: number): Point3[] =>
  [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z, -z].map((q): Point3 => [x, y, q])));

/** Turn points about the vertical axis through the joint (articulated machines). */
const turned = (points: readonly Point3[], deg: number): Point3[] =>
  points.map(([x, y, z]): Point3 => [x * Math.cos(deg * DEG) + z * Math.sin(deg * DEG), y, -x * Math.sin(deg * DEG) + z * Math.cos(deg * DEG)]);

function craneShots(m: CraneSpec, variantId: string, aspect: number, whole = false): CameraShots {
  const s = m.dimensions.wheelbaseMm / 3800;
  const k = m.dimensions.wheelbaseMm / 4300; // cab geometry is laid out in FC-21 leaflet units
  const variant = getBoomVariant(m, variantId);
  const cal = calibrateBoom(m, variant);
  const tracks = craneTracks(m, variant);
  const { own, X, pivotX, slewX, rearAxle, kx, ky } = craneFrame(m);
  // Chapter 2, engine scenes: three-quarter view down into the opened bay.
  const portrait = aspect < 1;
  // Cranes with measurements of their own also have their own height and engine (see craneLayout.ts).
  const kh = own.ky ?? k;
  const ke = own.ky ? Math.min(kx, ky) : k;
  // Middle of the engine: the radiator stands at the tail.
  const ex = own.ky ? X(-1.24) + 0.79 * ke : rearAxle - 0.45 * k;
  // Chapter 3 frames the full working envelope: rear of machine → max reach,
  // ground → published tip height (+ fly-jib allowance).
  const reachX = 0.35 * s + cal.maxLengthM + 1.2;
  // Key points of the machine, in the proportions of craneLayout.ts.
  const halfW = m.dimensions.overallWidthM / 2;
  const rear = boxPoints(X(-1.62), X(0.6), 0, 2.1 * kh, halfW);
  const nose = boxPoints(X(2.4), X(5.22), 0, 1.3 * kh, halfW);
  const rest = tracks.luff[0][1];
  const up = cal.tipRad / DEG;
  const boomZ = slewX === null ? -0.36 : 0;
  const boom = (luff: number, ext: number, hang: number, gear: Gear): Point3[] => {
    const [x, y] = boomTip(cal, luff * DEG, boomLength(cal, ext));
    const head = [pivotX + x, cal.pivotHeightM + y];
    const jib = gear.jib * FLY_JIB.lengthM;
    const tip = [head[0] + jib * Math.cos(luff * DEG + FLY_JIB.offsetRad), head[1] + jib * Math.sin(luff * DEG + FLY_JIB.offsetRad)];
    return [
      [head[0] + 0.4, head[1] + 0.4, boomZ],
      [tip[0] + 0.2, tip[1] + 0.2, boomZ],
      [tip[0] + 0.2 + gear.tool, tip[1] - hang, boomZ],
      [X(1.2), cal.pivotHeightM + 1.0, boomZ],
    ];
  };
  const body = [...rear, ...nose];
  /** Outrigger pads of a slewing crane. */
  const pads: Point3[] = m.slewing && slewX !== null ? boxPoints(slewX - m.slewing.baseM.rear, slewX + m.slewing.baseM.front, 0, 0, m.slewing.baseM.width / 2) : [];
  /** Boom head and hook at chapter position `cf`, turned about the slew ring. */
  const around = (cf: number, gear: Gear, size = 1): Point3[] => {
    const a = sampleScalar(tracks.slew, cf) * DEG;
    return boom(sampleScalar(tracks.luff, cf), sampleScalar(tracks.ext, cf), 1.6, gear).slice(0, 3).map(([x, y]): Point3 => [slewX! + (x - slewX!) * Math.cos(a) * size, y, -(x - slewX!) * Math.sin(a) * size]);
  };
  const turns = (from: number, to: number, gear: Gear, size = 1) => Array.from({ length: 13 }, (_, i) => around(lerp(from, to, i / 12), gear, size)).flat();
  /** Place in the cab, in metres on the side view of the leaflet (see CraneCab). */
  const cab = X;
  const cabZ = (z: number) => (own.ky ? (slewX === null ? 0.72 * (halfW / 1.25) : 1) + z - 0.72 : z * k);
  const ch3 = frameBox({ x0: -3.8 * s, x1: reachX, y0: -0.4, y1: variant.tipHeightM + 0.8 }, aspect, 1, 41, variant.slews ? 0.3 : 0.06);
  const ch3b = frameBox({ x0: -3.8 * s, x1: reachX, y0: -0.4, y1: variant.tipHeightM + 0.8 }, aspect, 1, 41, variant.slews ? 0.36 : 0.1);

  return {
    subjects: [
      { window: INTRO, points: (gear) => [...body, ...boom(rest, 0, 2.3, gear)], intro: true },
      { window: [-0.7, 0, 0.94, 1.02], points: (gear) => [...body, ...boom(rest, 0, 2.3, gear), ...(whole ? boom(BOOM_UP, 0, 0, gear) : [])], room: [1, 1.05] },
      // Furthest out while it is lowered and the extension has not yet come in
      { window: [0.94, 1.02, 1.24, 1.3], points: (gear) => [...body, ...boom(28, 0.35, 0.6, gear), ...boom(15, 0.35, 1.9, gear)], room: [1, 1] },
      variant.slews
        ? { window: [1.95, 2.02, 2.9, 3.0], points: (gear) => [...body, ...pads, ...turns(2.1, 2.9, gear)], room: [1, 1] }
        : { window: [1.95, 2.02, 2.9, 3.0], points: (gear) => [...rear, ...boom(up, 1, 0, gear), ...boom(0, 1, 2.6, gear), ...boom(rest, 1, 0, gear)], room: [1, 1] },
      // It takes over while the boom is still coming in, and the boom swings with the front
      // half, so the frame follows both.
      { window: [2.9, 3.0, 3.95, 4.02], points: (gear, cf) => {
          const ahead = [...rear, ...turned([...nose, ...boom(sampleScalar(tracks.luff, cf), sampleScalar(tracks.ext, cf), 1.6, gear)], sampleScalar(tracks.steer, cf))];
          // The frame opens to the whole circle before the boom starts to turn.
          const circle = slewX === null ? 0 : smoothstep(3.42, 3.6, cf);
          return circle ? [...ahead, ...pads, ...turns(3.6, 3.9, gear, circle)] : ahead;
        }, room: [1.02, 1.02] },
      { window: [4.24, 4.34, 4.95, 5.1], points: (gear) => [...body, ...boom(30, 0.3, 4.6, gear)], room: [1, 1.02] },
    ],
    pos: [
      [-1, 10.8 * s, 1.9, 11.6 * s],
      [0, 9.2 * s, 0.95, 8.6 * s],
      [0.75, 7.0 * s, 1.35, 10.9 * s],
      [1.03, 2.2 * s, 3.4, 13.0 * s],
      [1.24, 0.6 * s, 3.9, 12.2 * s],
      // power: low enough to look at the crankshaft
      [1.32, ex + 0.5 * ke, 2.55 * ke, 4.25 * ke],
      [1.5, ex - 0.6 * ke, 2.7 * ke, 4.2 * ke],
      // coolant: round to the radiator
      [1.56, ex - 1.9 * ke, 3.35 * ke, 4.3 * ke],
      [1.72, ex - 1.0 * ke, 3.2 * ke, 4.4 * ke],
      // exhaust: back and up, so the stack and the plume are in frame
      [1.79, ex - 0.2 * ke, 3.5 * ke, 5.1 * ke],
      [1.94, ex + 0.7 * ke, 3.3 * ke, 5.0 * ke],
      [2.06, ch3.pos[0] - 1.5, ch3.pos[1], ch3.pos[2]],
      [2.82, ch3b.pos[0] + 0.5, ch3b.pos[1], ch3b.pos[2] * 1.02],
      [3.06, -3.6 * s, 9.6, 9.8 * s],
      [3.8, 3.6 * s, 10.2, 9.4 * s],
      // To the door, through its window to the operator's eyes, and on to the instruments
      [4.04, cab(2.3), 2.0 * kh, cabZ(2.7)],
      [4.11, cab(2.86), 1.79 * kh, cabZ(0.86)],
      [4.23, cab(3.0), 1.72 * kh, cabZ(0.78)],
      // Glide out to the attachment view while the Chapter 5 panel is still up.
      [4.34, 12.4 * s, 4.6, 13.2],
      [4.6, 11.6 * s, 4.8, 14.0],
      [5.0, 11.8 * s, 5.0, 14.4],
      [5.1, 13.5 * s, 5.6, 15.0],
      [6.0, 15.5 * s, 6.2, 12.5],
    ],
    target: [
      [-1, 1.0 * s, 2.0, 0],
      [0, (portrait ? 1.7 : 1.2) * s, 1.9, 0],
      [0.75, (portrait ? 1.8 : 1.15) * s, 2.05, 0],
      [1.03, 1.1 * s, 2.4, 0],
      [1.24, 0.9 * s, 2.6, 0],
      [1.32, ex + 0.3 * ke, 1.3 * ke, 0],
      [1.5, ex + 0.25 * ke, 1.3 * ke, 0],
      [1.56, ex, 1.38 * ke, 0],
      [1.72, ex, 1.38 * ke, 0],
      [1.79, ex + 0.1 * ke, 1.85 * ke, 0],
      [1.94, ex + 0.1 * ke, 1.85 * ke, 0],
      [2.06, ch3.target[0], ch3.target[1], 0],
      [2.82, ch3b.target[0], ch3b.target[1], 0],
      [3.06, 0.6, 0.4, 0],
      [3.8, 0.8, 0.4, 0],
      [4.04, cab(3.3), 1.5 * kh, cabZ(0.72)],
      [4.11, cab(3.6), 1.34 * kh, cabZ(0.72)],
      [4.23, cab(3.6), 1.35 * kh, cabZ(0.72)],
      [4.34, (portrait ? 3.6 : 5.6) * s, 3.0, 0],
      [4.6, (portrait ? 3.6 : 5.6) * s, 3.1, 0],
      [5.0, 5.4 * s, 3.1, 0],
      [5.1, 2.6, 3.2, 0],
      [6.0, 2.6, 3.4, 0],
    ],
    fov: [
      [-1, 36],
      [0, 34],
      [1.0, 38],
      [1.24, 40],
      [1.32, 36],
      [1.93, 36],
      [2.06, 41],
      [2.9, 41],
      [3.06, 42],
      [4.0, 46],
      [4.2, 50],
      [4.34, 40],
      [6.0, 38],
    ],
    portraitDolly: [
      [-1, 1],
      [0, 1.1],
      [0.75, 1.35],
      [1.1, 1],
      [1.24, 1],
      [1.32, 0.5],
      [1.93, 0.5],
      [2.06, 0.4],
      [3.0, 0.4],
      [3.1, 1],
      [4.06, 0.6],
      [4.2, 0.6],
      [4.34, 1.1],
      [6.0, 1.1],
    ],
  };
}

/**
 * Truck crane, 14.4 m long with a boom of up to 44 m. Its nose points to the left, so that the
 * crane cab on its left side faces the camera. In Chapter 3 the frame grows with the boom.
 */
function truckShots(aspect: number): CameraShots {
  const portrait = aspect < 1;
  const { front, rear, tail, halfW, jacks, spread } = TRUCK;
  const body: Point3[] = [...boxPoints(stageX(front), stageX(rear), 0, 2.95, halfW), [stageX(-tail), 3.95, 1.2], [stageX(-tail), 3.95, -1.2]];
  const pads = boxPoints(stageX(jacks.front + jacks.stagger), stageX(jacks.rear), 0, 0, spread);
  /** Boom head with what hangs from it, turned about the slewing centre. */
  const boom = (luff: number, ext: number, slew: number, hang: number, gear?: Gear, size = 1): Point3[] => {
    const [x, y] = boomHead(luff * DEG, boomLengthAt(ext));
    const a = slew * DEG;
    const place = (px: number, py: number): Point3 => [stageX(px * Math.cos(a) * size), py, px * Math.sin(a) * size];
    const jib = gear?.lattice ?? 0;
    const at = (luff - (gear?.latticeDeg ?? 0)) * DEG;
    return [place(x + 0.5, y + 0.6), place(x + 0.5, y - hang), ...(jib ? [place(x + 0.4 + jib * Math.cos(at), y + 0.5 + jib * Math.sin(at)), place(x + 0.4 + jib * Math.cos(at), y - 1.8 + jib * Math.sin(at))] : [])];
  };
  const now = (cf: number): Point3[] => boom(sampleScalar(TRUCK_TRACKS.luff, cf), sampleScalar(TRUCK_TRACKS.ext, cf), sampleScalar(TRUCK_TRACKS.slew, cf), sampleScalar(TRUCK_TRACKS.rope, cf) + 1.8);
  const ex = ENGINE.position[0];
  return {
    subjects: [
      { window: INTRO, points: [...body, ...boom(0, 0, 0, 2.6)], intro: true },
      { window: [-0.7, 0, 0.94, 1.02], points: [...body, ...boom(0, 0, 0, 2.6)], room: [1, 1.05] },
      { window: [0.94, 1.02, 1.24, 1.3], points: [...body, ...boom(0, 0, 0, 2.4), ...boom(25, 0.05, 0, 0)], room: [1, 1] },
      { window: [1.95, 2.02, 2.9, 3.0], points: (_, cf) => {
          // As the boom runs out, the frame opens to the whole sector that it then sweeps.
          const out = smoothstep(2.3, 2.54, cf);
          return [...body, ...pads, ...now(cf), ...(out ? [...boom(80, out, 180, 0), ...boom(42, out, 180, 8 * out), ...boom(14, out, 180, 0)] : [])];
        }, room: [1, 1] },
      {
        window: [2.9, 3.0, 3.95, 4.02],
        points: (_, cf) => {
          const open = smoothstep(3.4, 3.58, cf);
          const circle = open ? Array.from({ length: 12 }, (_, i) => boom(26, 0, i * 30, 4, undefined, open)).flat() : [];
          return [...body, ...now(cf), ...pads.map(([x, y, z]): Point3 => [x, y, lerp(halfW * Math.sign(z), z, open)]), ...circle];
        },
        room: [1.02, 1.02],
      },
      { window: [4.24, 4.34, 4.95, 5.1], points: (gear) => [...body, ...boom(34, 0, 0, 4.8, gear)], room: [1, 1.02] },
    ],
    pos: [
      [-1, -12.5, 2.6, 15],
      [0, -10.5, 1.15, 12.5],
      [0.75, -7.5, 1.9, 16],
      [1.03, -3, 4.8, 18],
      [1.24, -1, 5.2, 17.5],
      [1.32, ex + 0.5, 3.1, 4.7],
      [1.5, ex - 0.6, 3.2, 4.6],
      [1.56, ex - 1.9, 3.8, 4.6],
      [1.72, ex - 1.0, 3.7, 4.8],
      [1.79, ex - 0.2, 4.0, 5.6],
      [1.94, ex + 0.7, 3.8, 5.5],
      [2.06, -3, 4.6, 24],
      [2.3, 3, 7, 36],
      [2.56, 7, 13, 58],
      [2.86, 13, 13, 58],
      [2.94, 8, 14, 40],
      [3.06, -7, 12, 16],
      [3.42, -2, 13, 17],
      [3.6, 5, 13, 19],
      [3.92, 8, 12.5, 19],
      // To the door of the crane cab, to the operator's eyes, and on to the instruments
      [4.05, 3.7, 3.7, 4.2],
      [4.12, 2.86, 3.28, 1.18],
      [4.23, 2.74, 3.2, 1.08],
      [4.34, -8, 6, 22],
      [4.6, -8.5, 6.2, 22.5],
      [5.0, -8, 6.4, 23],
      [5.1, -9, 6, 21],
      [6.0, -10, 6, 19],
    ],
    target: [
      [-1, -0.4, 2.1, 0],
      [0, -0.4, 2.2, 0],
      [0.75, -0.2, 2.3, 0],
      [1.03, 0, 2.6, 0],
      [1.24, 0, 2.8, 0],
      [1.32, ex + 0.3, 1.62, 0],
      [1.5, ex + 0.25, 1.62, 0],
      [1.56, ex, 1.7, 0],
      [1.72, ex, 1.7, 0],
      [1.79, ex - 0.1, 2.1, 0],
      [1.94, ex - 0.1, 2.1, 0],
      [2.06, 0.5, 2.6, 0],
      [2.3, 3, 8, 0],
      [2.56, 5, 20, 0],
      [2.86, 13, 17, 0],
      [2.94, 8, 14, 0],
      [3.06, 0.2, 0.8, 0],
      [3.92, 0.4, 0.8, 0],
      [4.05, 1.9, 2.85, 0.96],
      [4.12, 1.62, 2.74, 0.9],
      [4.23, 1.62, 2.76, 0.9],
      [4.34, -0.5, 4, 0],
      [5.0, -0.5, 4.2, 0],
      [6.0, 0, 3, 0],
    ],
    fov: [
      [-1, 36],
      [0, 34],
      [1.0, 38],
      [1.24, 40],
      [1.32, 36],
      [1.94, 36],
      [2.06, 40],
      [2.9, 40],
      [3.06, 42],
      [4.0, 44],
      [4.12, 56],
      [4.23, 56],
      [4.34, 40],
      [6.0, 38],
    ],
    portraitDolly: [
      [-1, 1],
      [0, 1],
      [1.24, 1],
      [1.32, 0.5],
      [1.94, 0.5],
      [2.06, 0.6],
      [3.0, 0.6],
      [3.1, 1],
      [4.06, portrait ? 0.5 : 0.6],
      [4.2, portrait ? 0.5 : 0.6],
      [4.34, 1],
      [6.0, 1],
    ],
  };
}

/** 0 while the loader works, 1 once the backhoe reaches out (Chapter 3). */
const digging = (cf: number) => smoothstep(2.2, 2.33, cf);

function backhoeShots(aspect: number, whole = false): CameraShots {
  // Keep the stack outlet clear of the instrument strip on portrait screens.
  const exhaustY = aspect < 1 ? 1.95 : 1.78;
  // Chapter 3 box: loader nose → extended reach; dig depth → working height.
  const ch3 = frameBox({ x0: 3.4, x1: -9.2, y0: -5.3, y1: 6.6 }, aspect, -1, 41, 0.04);
  // Loader raised, arm stowed across the rear frame.
  const body = ({ tool }: Gear): Point3[] => [...boxPoints(-2.95, 1.6, 0, 1.6, 1.07), ...boxPoints(1.6, 3.35 + tool, 0.2, 1.25, 1.25), [-2.1, 3.6, 0], [-2.6, 3.6, 0], [0.1, 2.95, -0.3], [-2.0, 2.9, 0.86]];
  return {
    subjects: [
      { window: INTRO, points: body, intro: true },
      { window: [-0.7, 0, 0.94, 1.02], points: body, room: [1, 1.05] },
      { window: [0.94, 1.02, 1.24, 1.3], points: (gear) => [...body(gear), [-5.6, 2.3, 0], [-4.4, 0.2, 0], [2.9, 3.0, 1.25], [4.15, 2.3, 1.25]], room: [1, 1] },
      // The loader works close to the machine. When the arm swings out, the frame opens to its
      // whole reach: rear, height and depth.
      {
        window: [1.95, 2.02, 2.9, 3.0],
        points: ({ tool }, cf) => {
          const out = digging(cf);
          return [...boxPoints(lerp(-3.0, -8.85, out), 3.35 + tool, 0, 0, 0), [2.6, 4.2, 0], [lerp(-2.4, -5.6, out), lerp(3.7, 6.35, out), 0], [lerp(-2.4, -4.4, out), lerp(0, -5.05, out), 0]];
        },
        room: [1, 1],
        underHud: digging,
      },
      { window: [2.9, 3.0, 3.5, 3.58], points: body, room: [1.04, 1.04] },
      { window: [3.54, 3.62, 3.95, 4.02], points: [...boxPoints(-3.9, -1.1, 0, 2.5, 1.15), [-2.9, 3.65, 0], ...(whole ? boxPoints(-1.1, 3.35, 0, 1.2, 1.25) : [])], room: [1.04, 1.04] },
      { window: [4.24, 4.34, 4.95, 5.1], points: ({ tool }) => [...boxPoints(-5.3, 4.35 + tool, 0, 1.4, 0.6), [-4.0, 3.0, 0], [-1.0, 3.2, 0]], room: [1, 1.02] },
    ],
    pos: [
      [-1, 9.2, 2.0, 9.4],
      [0, 8.0, 0.95, 7.3],
      [0.75, 6.6, 1.35, 8.8],
      [1.03, 0.2, 2.7, 9.4],
      [1.24, -0.8, 3.0, 9.0],
      // Engine scenes: down into the bay, over the opened hood and near loader arm.
      [1.32, 1.0, 2.15, 3.35],
      [1.5, 1.6, 2.2, 3.2],
      [1.56, 2.9, 2.6, 3.0],
      [1.72, 2.2, 2.55, 3.2],
      [1.79, 2.1, 2.9, 5.2],
      [1.93, 1.4, 2.8, 5.4],
      // Orbit around the nose (never through the machine) to reach the far side.
      [1.97, 10.0, 5.0, 4.0],
      [2.02, 10.0, 4.6, -10.0],
      // Ch3 is shot from the far (−Z) side so the dig reaches toward screen-right,
      // away from the chapter panel.
      [2.06, ch3.pos[0], ch3.pos[1], ch3.pos[2]],
      [2.82, ch3.pos[0] - 0.6, ch3.pos[1] + 0.4, ch3.pos[2] * 1.03],
      // Back around the nose, as far away as on the way there
      [2.92, 8.0, 5.0, -10.5],
      [2.99, 12.0, 5.8, 0.5],
      [3.06, 6.2, 6.0, 7.2],
      [3.5, 4.8, 6.2, 8.0],
      // Round to the rear: stabilizers go down, the king post slides along its rails.
      [3.6, -7.0, 3.4, 5.4],
      [3.95, -7.4, 3.2, 4.6],
      // Front-left of the cab so the stowed backhoe boom stays behind it.
      [4.06, 1.3, 2.75, 3.9],
      [4.2, 0.7, 2.65, 3.5],
      // Wide enough for the rear tool on one side and the pallet forks on the other.
      [4.34, 0.4, 3.3, 13.6],
      [4.6, 0.1, 3.4, 13.9],
      [5.0, 0.2, 3.5, 14.2],
      [5.1, 8.6, 4.0, 10.0],
      [6.0, 9.6, 4.4, 8.0],
    ],
    target: [
      [-1, 0.0, 1.35, 0],
      [0, 0.1, 1.45, 0],
      [0.75, 0.0, 1.55, 0],
      [1.03, -0.3, 1.6, 0],
      [1.24, -0.4, 1.6, 0],
      [1.32, 0.5, 1.24, 0],
      [1.5, 0.55, 1.24, 0],
      [1.56, 0.75, 1.28, 0],
      [1.72, 0.75, 1.28, 0],
      [1.79, 0.35, exhaustY, 0],
      [1.93, 0.35, exhaustY, 0],
      [2.06, ch3.target[0], ch3.target[1], 0],
      [2.82, ch3.target[0] - 0.4, ch3.target[1], 0],
      [3.06, 0.0, 0.5, 0],
      [3.5, -0.2, 0.5, 0],
      [3.6, -1.9, 1.15, 0],
      [3.95, -1.9, 1.15, 0],
      [4.06, -0.75, 2.0, 0],
      [4.2, -0.8, 2.0, 0],
      [4.34, -0.35, 1.5, 0],
      [4.6, -0.35, 1.5, 0],
      [5.0, -0.35, 1.5, 0],
      [5.1, -0.3, 1.6, 0],
      [6.0, -0.3, 1.6, 0],
    ],
    fov: [
      [-1, 36],
      [0, 34],
      [1.0, 38],
      [1.24, 40],
      [1.32, 36],
      [1.93, 36],
      [2.06, 41],
      [2.9, 41],
      [3.06, 42],
      [4.0, 44],
      [4.2, 46],
      [4.34, 40],
      [6.0, 38],
    ],
    portraitDolly: [
      [-1, 1],
      [0, 1],
      [1.24, 1],
      [1.32, 0.55],
      [1.93, 0.55],
      [2.06, 0.62],
      [3.0, 0.62],
      [3.1, 1],
      [3.6, 0.8],
      [4.06, 0.6],
      [4.2, 0.6],
      [4.34, 1],
      [6.0, 1],
    ],
  };
}

/** Soil compactor: 5.4 m long, 3.1 m high, hood and radiator at the tail (−x). */
function compactorShots(aspect: number): CameraShots {
  const portrait = aspect < 1;
  const rear: Point3[] = [...boxPoints(-3.1, -2.2, 0.5, 1.4, 1.0), ...boxPoints(-2.3, -0.7, 0, 1.6, 1.14), [-0.93, 3.12, 0.78], [-0.93, 3.12, -0.78], [0.86, 3.05, 0.78], [0.86, 3.05, -0.78]];
  const drum = boxPoints(0.3, 2.66, 0, 1.35, 1.14);
  return {
    subjects: [
      { window: INTRO, points: [...rear, ...drum], intro: true },
      { window: [-0.7, 0, 0.94, 1.02], points: [...rear, ...drum], room: [1, 1.05] },
      { window: [0.94, 1.02, 1.24, 1.3], points: [...rear, ...drum], room: [1, 1] },
      { window: [3.0, 3.06, 3.52, 3.58], points: [...rear, ...turned(drum, 37), ...turned(drum, -37)], room: [1.02, 1.02] },
      { window: [3.56, 3.62, 3.95, 4.02], points: [...rear, ...drum], room: [1.06, 1.06] },
      { window: [4.24, 4.34, 4.95, 5.1], points: [...rear, ...drum], room: [1, 1.03] },
    ],
    pos: [
      [-1, 7.8, 1.9, 8.0],
      [0, 6.7, 0.95, 6.2],
      [0.75, 5.0, 1.45, 7.6],
      [1.03, 0.4, 2.8, 8.9],
      [1.24, -0.5, 3.1, 8.6],
      // Engine scenes: over the rear tyre into the opened hood.
      [1.32, -1.3, 2.75, 3.7],
      [1.5, -2.2, 2.85, 3.6],
      [1.56, -3.5, 3.2, 3.5],
      [1.72, -2.7, 3.1, 3.7],
      [1.79, -1.7, 3.1, 4.7],
      [1.94, -1.0, 2.95, 4.7],
      // Ch3: along the cut edge of the soil, then in on the drum.
      [2.08, 1.0, 1.35, 8.8],
      [2.3, 2.3, 0.8, 6.5],
      [2.85, 1.5, 1.0, 6.9],
      [3.06, -2.0, 6.4, 6.2],
      [3.5, 2.4, 6.8, 5.6],
      // Head-on for the oscillation of the drum half.
      [3.6, 7.2, 1.7, 2.3],
      [3.95, 6.8, 1.9, 3.1],
      [4.06, 2.6, 3.2, 3.1],
      [4.2, 2.1, 3.05, 2.8],
      [4.34, 4.0, 2.3, 8.2],
      [4.6, 3.6, 2.35, 8.4],
      [5.0, 3.8, 2.4, 8.6],
      [5.1, 6.4, 3.2, 7.4],
      [6.0, 7.2, 3.4, 6.2],
    ],
    target: [
      [-1, 0.0, 1.35, 0],
      [0, 0.05, 1.45, 0],
      [0.75, -0.1, 1.5, 0],
      [1.03, -0.3, 1.2, 0],
      [1.24, -0.4, 1.2, 0],
      [1.32, -1.78, 1.62, 0],
      [1.5, -1.8, 1.62, 0],
      [1.56, -2.05, 1.66, 0],
      [1.72, -2.05, 1.66, 0],
      [1.79, -1.75, 1.98, 0],
      [1.94, -1.75, 1.98, 0],
      [2.08, 0.3, 0.9, 0],
      [2.3, portrait ? 1.45 : 1.75, 0.2, 0],
      [2.85, portrait ? 1.35 : 1.6, 0.2, 0],
      [3.06, 0.0, 0.7, 0],
      [3.5, 0.0, 0.7, 0],
      [3.6, 0.9, 1.15, 0],
      [3.95, 0.8, 1.15, 0],
      [4.06, -0.1, 2.1, 0],
      [4.2, -0.15, 2.05, 0],
      [4.34, 0.0, 1.4, 0],
      [4.6, 0.0, 1.4, 0],
      [5.0, 0.0, 1.4, 0],
      [5.1, 0.0, 1.4, 0],
      [6.0, 0.0, 1.4, 0],
    ],
    fov: [
      [-1, 36],
      [0, 34],
      [1.0, 38],
      [1.24, 40],
      [1.32, 36],
      [1.94, 36],
      [2.08, 38],
      [2.9, 38],
      [3.06, 42],
      [4.0, 42],
      [4.2, 44],
      [4.34, 38],
      [6.0, 38],
    ],
    portraitDolly: [
      [-1, 1],
      [0, 1],
      [1.24, 1],
      [1.32, 0.5],
      [1.94, 0.5],
      [2.08, 0.75],
      [2.3, 0.45],
      [2.9, 0.45],
      [3.1, 0.9],
      [4.06, 0.6],
      [4.2, 0.6],
      [4.34, 1],
      [6.0, 1],
    ],
  };
}

/** Tractors, 2.7 to 4.4 m long: every position follows the size of the model. */
function tractorShots(L: ReturnType<typeof tractorLayout>, aspect: number): CameraShots {
  const portrait = aspect < 1;
  const { q, rearX, hood } = L;
  const half = L.width / 2;
  const k = (L.frontEnd - L.rearEnd) / 3.74;
  const { station } = L.model.look;
  const top = L.height;
  // Highest parts: exhaust, sun roof or cabin, or the seat and the steering wheel of the smallest.
  const roof: Point3[] =
    station === 'cabin'
      ? boxPoints(rearX - 0.6, hood.dash + 0.34, top, top, 0.74)
      : station === 'canopy'
        ? boxPoints(rearX - 0.5 * q, rearX + 0.98 * q, top, top, 0.62 * q)
        : [[L.compact ? hood.dash : L.stack.x, top, L.compact ? 0 : L.stack.z], [rearX - 0.1, hood.cowlY + 0.12, 0.2]];
  const body: Point3[] = [...boxPoints(L.rearEnd, rearX + L.rear.r, 0, L.fenderY, half), ...boxPoints(hood.dash, L.frontEnd, 0, hood.noseY, Math.max(hood.half, L.front.z + L.front.widthM / 2)), ...roof];
  const tool = boxPoints(L.rearEnd - 1.0 * q, rearX, 0, 1.0 * q, Math.max(half, implementWidth(L) / 2));
  // Chapter 4: the tractor drives once around its circle to the left. Its corners reach a
  // little beyond the path of the outer front wheel. Without a published circle it stands.
  const circle = turning(L, 'l');
  const around = circle
    ? [[circle.radius + 0.3, 0], [circle.radius + 0.1, hood.cowlY], [circle.radius - 0.5, top]].flatMap(([r, y]) =>
        Array.from({ length: 12 }, (_, i): Point3 => [rearX + r * Math.cos((i * Math.PI) / 6), y, r * Math.sin((i * Math.PI) / 6) - circle.centre]),
      )
    : body;
  const ex = L.engine.position[0] + BLOCK[L.model.engine.cylinders][0] * L.engine.scale;
  const e = L.engine.scale / 0.78;
  return {
    subjects: [
      { window: INTRO, points: body, intro: true },
      { window: [-0.7, 0, 0.94, 1.02], points: body, room: [1, 1.05] },
      { window: [0.94, 1.02, 1.24, 1.3], points: body, room: [1, 1] },
      { window: [1.95, 2.02, 2.95, 3.05], points: [...tool, ...body], room: [1, 1] },
      { window: [2.95, 3.05, 3.92, 4.0], points: around, room: [1, 1] },
      { window: [4.24, 4.34, 4.95, 5.1], points: body, room: [1.02, 1.05] },
    ],
    pos: [
      [-1, 5.9 * k, 1.5 * k, 5.6 * k],
      [0, 5.0 * k, 0.8 * k, 4.5 * k],
      [0.75, 3.5 * k, 1.15 * k, 5.6 * k],
      // Ch2: from behind on the left, where the lift and its oil lines are
      [1.03, -3.4 * k, 1.9 * k, 5.0 * k],
      [1.24, -2.6 * k, 2.1 * k, 5.2 * k],
      [1.32, ex + 0.5 * e, 1.95 * e, 2.75 * e],
      [1.5, ex - 0.45 * e, 2.0 * e, 2.7 * e],
      [1.56, ex + 1.5 * e, 2.25 * e, 2.6 * e],
      [1.72, ex + 0.8 * e, 2.2 * e, 2.8 * e],
      [1.79, ex + 0.5 * e, 2.5 * e, 3.6 * e],
      [1.94, ex - 0.3 * e, 2.4 * e, 3.6 * e],
      // Ch3: low beside the linkage
      [2.06, -5.0 * k, 1.5 * k, 4.0 * k],
      [2.5, -4.6 * k, 1.35 * k, 4.4 * k],
      [2.9, -3.7 * k, 1.2 * k, 5.0 * k],
      ...(circle ? ([[3.1, 2.4, 8.2, 6.2], [3.9, 3.2, 8.0, 6.0]] as const) : ([[3.1, 4.6 * k, 2.6 * k, 3.6 * k], [3.9, 4.9 * k, 2.4 * k, 2.6 * k]] as const)),
      [4.06, hood.dash + 1.15 * q, 2.35 * q, 2.1 * q],
      [4.2, hood.dash + 0.85 * q, 2.25 * q, 1.85 * q],
      [4.34, 3.6 * k, 1.75 * k, 5.6 * k],
      [4.6, 3.0 * k, 1.8 * k, 5.9 * k],
      [5.0, 2.6 * k, 1.85 * k, 6.1 * k],
      [5.1, 4.6 * k, 2.4 * k, 5.4 * k],
      [6.0, 5.4 * k, 2.6 * k, 4.6 * k],
    ],
    target: [
      [-1, 0.1, 0.95 * q, 0],
      [0, 0.1, 1.0 * q, 0],
      [0.75, 0.05, 1.05 * q, 0],
      [1.03, -0.1, 0.9 * q, 0],
      [1.24, 0, 0.9 * q, 0],
      [1.32, ex + 0.06 * e, 0.86 * e, 0],
      [1.5, ex + 0.04 * e, 0.86 * e, 0],
      [1.56, ex + 0.26 * e, 0.92 * e, 0],
      [1.72, ex + 0.26 * e, 0.92 * e, 0],
      [1.79, ex + 0.2 * e, 1.28 * e, 0],
      [1.94, ex + 0.2 * e, 1.28 * e, 0],
      [2.06, rearX - 0.5 * q, 0.6 * q, 0],
      [2.9, rearX - 0.4 * q, 0.6 * q, 0],
      [3.1, 0, 0.2, 0],
      [3.9, 0, 0.2, 0],
      [4.06, rearX + 0.52 * q, 1.28 * q, 0],
      [4.2, rearX + 0.56 * q, 1.3 * q, 0],
      [4.34, 0, 0.95 * q, 0],
      [5.0, 0, 0.95 * q, 0],
      [6.0, 0, 1.0 * q, 0],
    ],
    fov: [
      [-1, 34],
      [0, 34],
      [1.0, 36],
      [1.24, 36],
      [1.94, 36],
      [2.06, 36],
      [3.0, 36],
      [3.1, 40],
      [3.9, 40],
      [4.06, 42],
      [4.2, 42],
      [4.34, 36],
      [6.0, 36],
    ],
    portraitDolly: [
      [-1, 1],
      [0, 1],
      [1.24, 1],
      [1.32, 0.5],
      [1.94, 0.5],
      [2.06, 0.9],
      [3.1, 1],
      [4.06, portrait ? 0.62 : 1],
      [4.2, portrait ? 0.62 : 1],
      [4.34, 1],
      [6.0, 1],
    ],
  };
}
