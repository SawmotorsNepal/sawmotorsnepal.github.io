import { figuresOf, tyreRig, type DriveType, type TractorModel, type TractorModelId } from '../../../../data/tractors';
import { clamp } from '../../../../lib/tracks';
import { FRONT } from '../../engine/enginePipes';
import type { V3 } from '../../parts/geometry';

/** Face of a blue hood: lamp frame and grille. Heights and depths in metres at body size 1. */
interface Face {
  frame: 'pearl' | 'trim';
  /** Lower and upper edge of the lamp frame, and how far it reaches back along the side. */
  low: number;
  high: number;
  side: number;
  lamp: { width: number; height: number; y: number; z: number; proud?: true };
  /** Round emblem between the lamps. */
  emblem?: true;
  grille: { low: number; side: number; cuts: readonly number[] };
}

/**
 * The DI 305 NG and the DI 854 NG wear the hood of the larger DI tractors with another front end.
 * Measured in their leaflet photos: the rims, whose size is known, give the place of the camera.
 */
interface LightNG {
  /** Nose, dashboard and front end, in metres ahead of the rear axle. */
  nose: number;
  dash: number;
  end: number;
  /** Along the hood from the nose (0) to the dashboard (1): the rubber strap and the filler cap. */
  strap: number;
  cap: number;
  /** Highest points of the hood and of the cowl. */
  topY: number;
  cowlY: number;
  /** The exhaust behind the nose, and the two ends of its silencer above the ground. */
  stack: number;
  silencer: readonly [from: number, to: number];
  /** Foot of the steering column, ahead of the rear axle and above the ground. */
  column: readonly [x: number, y: number];
  /** Mirror on the right of the cowl: its bracket ahead of the rear axle, and its height. */
  mirror: readonly [foot: number, y: number];
  front: 'plate' | 'bumper';
  face: Face;
}
const LIGHT_NG: Partial<Record<TractorModelId, LightNG>> = {
  di305: {
    nose: 2.385,
    dash: 0.945,
    end: 2.41,
    strap: 0.635,
    cap: 0.69,
    topY: 1.45,
    cowlY: 1.565,
    stack: 0.844,
    silencer: [1.254, 1.604],
    column: [0.832, 1.317],
    mirror: [1.182, 1.594],
    front: 'plate',
    face: { frame: 'trim', low: 1.163, high: 1.286, side: 0.127, lamp: { width: 0.12, height: 0.094, y: 1.212, z: 0.135, proud: true }, grille: { low: 0.845, side: 0.222, cuts: [0.898, 0.975, 1.088] } },
  },
  di854: {
    nose: 2.525,
    dash: 0.95,
    end: 2.87,
    strap: 0.751,
    cap: 0.885,
    topY: 1.505,
    cowlY: 1.6,
    stack: 0.895,
    silencer: [1.3, 1.677],
    column: [0.804, 1.429],
    mirror: [1.24, 1.697],
    front: 'bumper',
    face: { frame: 'pearl', low: 1.178, high: 1.328, side: 0.115, lamp: { width: 0.125, height: 0.09, y: 1.264, z: 0.16 }, emblem: true, grille: { low: 0.876, side: 0.207, cuts: [0.933, 1.035, 1.142] } },
  },
};

/**
 * Proportions of an ACE tractor, from the figures of its leaflet (length, wheelbase, height,
 * width, track and tyre sizes) and, for everything the leaflet does not measure, from its
 * cover photo. Origin: on the ground, halfway between the axles; x forward, y up, z to the
 * right, metres. Pure numbers: the rig, the camera, and the side views of Chapter 6 share them.
 */
export function tractorLayout(model: TractorModel, drive: DriveType) {
  const F = figuresOf(model, drive);
  const { station, weights } = model.look;
  const compact = model.look.livery === 'orange';
  const large = model.engine.cylinders === 4;
  const light = LIGHT_NG[model.id];
  /** Size of the bodywork: 1 = the DI tractors with two or three cylinders. */
  const q = compact ? 0.74 : large ? 1.09 : 1;

  const front = tyreRig(F.tyres.front);
  const rear = tyreRig(F.tyres.rear);
  const wb = F.wheelbaseMm / 1000;
  const rearX = -wb / 2;
  const frontX = wb / 2;
  const frontR = front.diameterM / 2;
  const rearR = rear.diameterM / 2;

  // Both versions of a model wear the same body, which stands on the rear axle; only the front
  // axle moves. The published length runs from the hitch to the hanging front weights.
  const longest = figuresOf(model, '4wd');
  const behind = light ? 1.0 : rearR + (station === 'cabin' ? 0.17 : 0.12);
  const ballast = compact ? 0.24 : weights.count > 6 ? 0.47 : 0.36;
  const nose = light ? rearX + light.nose : rearX + longest.lengthMm / 1000 - behind - ballast;
  const dash = rearX + (light?.dash ?? 1.0 * q);

  // Every leaflet prints the width or the track, most of them both.
  const width = F.widthMm ? F.widthMm / 1000 : F.trackMm!.rear[0] / 1000 + rear.widthM;
  const pick = (mm: readonly number[] | undefined, wanted: number) => (mm ? clamp(wanted, mm[0] / 1000, mm[mm.length - 1] / 1000) : wanted);
  const rearTrack = pick(F.trackMm?.rear, width - rear.widthM - 0.02);
  // Within the published range: narrow on ribbed tyres, wide enough for a driven tyre to clear the hood at full lock.
  const frontTrack = pick(F.trackMm?.front, Math.max(F.trackMm ? F.trackMm.front[0] / 1000 + 0.02 : 1.22, drive === '4wd' ? 2 * 0.64 * (q / 1.09) + front.widthM : 0));
  const height = F.heightMm / 1000;

  const hood = {
    nose,
    dash,
    /** Upper edge at the nose, in the middle and at the cowl in front of the steering wheel. */
    noseY: 1.3 * q,
    topY: (light?.topY ?? 1.42) * q,
    cowlY: (light?.cowlY ?? 1.52) * q,
    chinY: 0.8 * q,
    bellyY: 1.07 * q,
    half: compact ? 0.235 : large ? 0.315 : 0.285,
  };
  const floorY = 0.74 * q;
  // Exhaust on the right side. Open tractors measure their height up to its tip.
  const stackX = station === 'cabin' ? dash + 0.12 : nose - (light?.stack ?? 0.62) * q;
  const stackTop = station === 'open' && !compact ? height : station === 'cabin' ? height - 0.36 : height - 0.2;
  const engineScale = compact ? 0.56 : large ? 0.84 : 0.78;
  // The radiator stands right behind the grille; an engine with two cylinders is one shorter.
  const engine: V3 = [nose - 0.13 * q - (0.82 + FRONT[model.engine.cylinders]) * engineScale, 0.5 * q, 0];

  return {
    model,
    drive,
    q,
    compact,
    large,
    light,
    four: drive === '4wd',
    rearX,
    frontX,
    wheelbase: wb,
    /** `pinZ`: the king pin that a front wheel turns about, at the inner edge of its tyre. */
    front: { ...front, r: frontR, z: frontTrack / 2, pinZ: frontTrack / 2 - front.widthM / 2 + (drive === '4wd' ? 0.02 : -0.045) * q },
    rear: { ...rear, r: rearR, z: rearTrack / 2 },
    width,
    height,
    hood,
    floorY,
    clearance: F.clearanceMm ? F.clearanceMm / 1000 : undefined,
    /** Ends of the machine: hanging weights or front frame, and the hitch. */
    frontEnd: rearX + (light?.end ?? F.lengthMm / 1000 - behind),
    rearEnd: rearX - behind,
    ballast,
    fenderY: rear.diameterM + 0.09 * q,
    stack: { x: stackX, z: hood.half + (compact ? 0.02 : 0.085), y0: hood.bellyY - 0.02, top: stackTop },
    engine: { position: engine, scale: engineScale },
    /** Three-point linkage: pivots on the axle housing. */
    link: {
      x: rearX - 0.1 * q,
      y: 0.5 * q,
      length: 0.84 * q,
      armX: rearX - 0.12 * q,
      armY: 0.98 * q,
      armLength: 0.3 * q,
      // On a bracket behind the housing, at the height where a raised implement stays almost level
      topX: rearX - 0.37 * q,
      topY: 1.0 * q,
      half: 0.3 * q,
    },
    pto: { x: rearX - 0.34 * q, y: 0.63 * q },
  };
}

export type Layout = ReturnType<typeof tractorLayout>;
