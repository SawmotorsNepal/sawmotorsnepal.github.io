import { figuresOf, tyreRig, type DriveType, type TractorModel } from '../../../../data/tractors';
import { clamp } from '../../../../lib/tracks';
import type { V3 } from '../../parts/geometry';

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
  /** Size of the bodywork: 1 = the three-cylinder DI tractors. */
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
  const behind = rearR + (station === 'cabin' ? 0.17 : 0.12);
  const ballast = compact ? 0.24 : weights.count > 6 ? 0.47 : 0.36;
  const nose = rearX + longest.lengthMm / 1000 - behind - ballast;
  const dash = rearX + 1.0 * q;

  const width = F.widthMm ? F.widthMm / 1000 : F.trackMm.rear[0] / 1000 + rear.widthM;
  const pick = (mm: readonly number[], wanted: number) => clamp(wanted, mm[0] / 1000, mm[mm.length - 1] / 1000);
  const rearTrack = pick(F.trackMm.rear, width - rear.widthM - 0.02);
  // Within the published range: narrow on ribbed tyres, wide enough for a driven tyre to clear the hood at full lock.
  const frontTrack = pick(F.trackMm.front, Math.max(F.trackMm.front[0] / 1000 + 0.02, drive === '4wd' ? 2 * 0.64 * (q / 1.09) + front.widthM : 0));
  const height = F.heightMm / 1000;

  const hood = {
    nose,
    dash,
    /** Upper edge at the nose, in the middle and at the cowl in front of the steering wheel. */
    noseY: 1.3 * q,
    topY: 1.42 * q,
    cowlY: 1.52 * q,
    chinY: 0.8 * q,
    bellyY: 1.07 * q,
    half: compact ? 0.235 : large ? 0.315 : 0.285,
  };
  const floorY = 0.74 * q;
  // Exhaust on the right side. Open tractors measure their height up to its tip.
  const stackX = station === 'cabin' ? dash + 0.12 : nose - 0.62 * q;
  const stackTop = station === 'open' && !compact ? height : station === 'cabin' ? height - 0.36 : height - 0.2;
  const engineScale = compact ? 0.56 : large ? 0.84 : 0.78;
  const engine: V3 = [nose - 0.13 * q - 0.82 * engineScale, 0.5 * q, 0];

  return {
    model,
    drive,
    q,
    compact,
    large,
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
    frontEnd: rearX - behind + F.lengthMm / 1000,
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
