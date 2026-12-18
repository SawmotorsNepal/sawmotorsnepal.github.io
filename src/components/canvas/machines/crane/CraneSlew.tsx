import { useImperativeHandle, useRef, type Ref } from 'react';
import type { Group } from 'three';
import type { Slewing } from '../../../../data/machines';
import { clamp, ease, lerp } from '../../../../lib/tracks';
import { PIVOT } from '../../batch/bakeRig';
import { CanvasDecal, drawWordmark } from '../../parts/CanvasDecals';
import { along, Bolts, GrabLoop } from '../../parts/Details';
import { arcPoints, geo, plate, type Corner } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { Strut } from '../../parts/Strut';
import type { Layout } from './craneLayout';

/**
 * What the FEX 360 has and the other cranes do not: an upper part that turns on a ring, with the
 * counterweight behind the boom pin, and four outriggers. Measured on the side and plan views
 * of its leaflet, in metres from the slewing centre.
 */

const zs = [1, -1] as const;
type Ring = NonNullable<Layout['slew']>;

/** Slew ring on the deck of the front half. It stands still. */
export function SlewRing({ slew }: { slew: Ring }) {
  const mats = useMats();
  const { x, ringY, ringTop } = slew;
  const bolts = Array.from({ length: 20 }, (_, i) => (i / 20) * Math.PI * 2);
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={geo.cylY0(0.52, ringTop - ringY - 0.05, 48)} material={mats.graphite} position={[0, ringY, 0]} />
      <mesh geometry={geo.cylY0(0.57, 0.05, 48)} material={mats.blackGloss} position={[0, ringY + 0.02, 0]} />
      <mesh geometry={geo.cylY0(0.5, 0.05, 48)} material={mats.steel} position={[0, ringTop - 0.05, 0]} />
      {bolts.map((a) => (
        <mesh key={a} geometry={geo.cylY0(0.014, 0.018, 6)} material={mats.steel} position={[Math.cos(a) * 0.545, ringY + 0.07, Math.sin(a) * 0.545]} />
      ))}
      {/* slewing motor with its gearbox */}
      <mesh geometry={geo.cylY0(0.085, 0.3, 24)} material={mats.graphite} position={[0.5, ringY + 0.02, -0.46]} />
      <mesh geometry={geo.cylY0(0.06, 0.16, 20)} material={mats.blackGloss} position={[0.5, ringY + 0.3, -0.46]} />
    </group>
  );
}

/** Painted pedestal with two cheeks that carry the boom pin, and the counterweight behind them. */
export function Superstructure({ L }: { L: Layout }) {
  const mats = useMats();
  const { ringTop } = L.slew!;
  const pin = L.pivot.x - L.slew!.x;
  const cheek: Corner[] = [
    [-0.46, ringTop, 0.02],
    [0.44, ringTop, 0.02],
    [0.4, 2.1, 0.1],
    [0.14, 2.5, 0.12],
    [-0.12, 3.1, 0.04],
    [-1.6, 3.1, 0.02],
    [-1.6, 2.55, 0.02],
    [-0.72, 2.53, 0.14],
    [-0.52, 2.28, 0.1],
  ];
  // Counterweight: painted tail, hazard stripes at its ends
  const tail = { x0: -2.48, x1: -1.5, y0: 2.52, y1: 3.1, z: 1.04 };
  const mid = (tail.x0 + tail.x1) / 2;
  const midY = (tail.y0 + tail.y1) / 2;
  const h = tail.y1 - tail.y0;
  return (
    <group position={[L.slew!.x, 0, 0]}>
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.275]}>
          <mesh geometry={plate(cheek, 0.07, { bevel: 0.014 })} material={mats.paint} />
          <Bolts material={mats.paint} at={along([-1.42, 2.98, s * 0.036], [-0.4, 2.98, s * 0.036], 5)} radius={0.02} />
          {/* stiffening rib down to the ring */}
          <mesh geometry={plate([[-0.34, ringTop], [-0.28, ringTop], [-0.2, 2.45], [-0.26, 2.45]], 0.06, { bevel: 0.008 })} material={mats.paint} position={[0, 0, s * 0.05]} />
        </group>
      ))}
      <mesh geometry={geo.box(0.94, 0.08, 0.98, 0.02)} material={mats.paint} position={[0, ringTop + 0.04, 0]} />
      <mesh geometry={plate([[-0.5, ringTop + 0.08], [-0.44, ringTop + 0.08], [-0.5, 2.3], [-0.7, 2.53], [-0.74, 2.5], [-0.56, 2.28]], 0.5, { bevel: 0.006 })} material={mats.paint} />
      <mesh geometry={plate([[0.4, ringTop + 0.08], [0.45, ringTop + 0.08], [0.41, 2.1], [0.35, 2.1]], 0.5, { bevel: 0.006 })} material={mats.paint} />
      {/* bosses of the derricking cylinders */}
      <mesh geometry={geo.cylZ(0.075, L.liftZ * 2 + 0.2, 28)} material={mats.paint} position={[L.liftBase[0] - L.slew!.x, L.liftBase[1], 0]} />
      <mesh geometry={geo.cylZ(0.045, L.liftZ * 2 + 0.24, 24)} material={mats.blackGloss} position={[L.liftBase[0] - L.slew!.x, L.liftBase[1], 0]} />

      {/* counterweight with a cut corner on the underside */}
      <mesh geometry={plate([[tail.x0, tail.y0 + 0.03, 0.03], [tail.x1, tail.y0, 0.02], [tail.x1, tail.y1, 0.02], [tail.x0, tail.y1, 0.04]], tail.z * 2, { bevel: 0.02 })} material={mats.paint} />
      {zs.map((s) => (
        <group key={`cw${s}`}>
          <mesh geometry={geo.box(tail.x1 - tail.x0 - 0.04, h - 0.04, 0.004, 0)} material={mats.chevron} position={[mid, midY, s * (tail.z + 0.002)]} />
          <mesh geometry={geo.box(0.004, h - 0.04, 0.3, 0)} material={mats.chevron} position={[tail.x1 + 0.002, midY, s * (tail.z - 0.17)]} />
          <mesh geometry={geo.box(0.08, 0.07, 0.008, 0.004)} material={mats.reflector} position={[tail.x1 - 0.06, tail.y1 - 0.06, s * (tail.z + 0.006)]} />
          <GrabLoop position={[-1.1, tail.y1, s * 0.3]} width={0.14} height={0.14} />
        </group>
      ))}
      <group position={[tail.x0 - 0.004, midY, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <CanvasDecal id="wordmark" width={1.16} height={0.31} draw={drawWordmark} />
      </group>
      <Bolts axis="x" at={[[tail.x0 - 0.002, tail.y0 + 0.08, 0.86], [tail.x0 - 0.002, tail.y0 + 0.08, -0.86], [tail.x0 - 0.002, tail.y1 - 0.08, 0.86], [tail.x0 - 0.002, tail.y1 - 0.08, -0.86]]} radius={0.02} />
      {/* frame under the winch */}
      <mesh geometry={geo.box(0.62, 0.05, 0.66, 0.01)} material={mats.graphite} position={[pin + L.winch.x, tail.y1 + 0.025, 0]} />
      {zs.map((s) => (
        <Strut key={`hr${s}`} from={[-1.3, tail.y0 - 0.02, s * 0.5]} to={[-1.3, tail.y0 - 0.16, s * 0.5]} radius={0.014} material={mats.paint} />
      ))}
      <Strut from={[-1.3, tail.y0 - 0.16, -0.5]} to={[-1.3, tail.y0 - 0.16, 0.5]} radius={0.014} material={mats.paint} />
      <mesh geometry={plate([...arcPoints(pin, L.pivot.y, 0.15, 0, 360, 24)], 0.66, { bevel: 0.01 })} material={mats.paint} />
    </group>
  );
}

/** Flat deck up to the nose, a black front with the lettering between the lamps, the white bumper below. */
export function SlewBumper({ L }: { L: Layout }) {
  const mats = useMats();
  const { X, Y, kz, halfW } = L;
  const B = L.bumper;
  const x = X(5.1);
  const deckY = Y(1.335);
  const inner = 2 * (halfW - 0.64 * kz);
  const low = { y0: Y(0.5), y1: Y(0.93) };
  return (
    <group>
      <mesh geometry={geo.box(x - X(4.55) + 0.04, 0.03, 2 * (halfW - 0.05), 0.008)} material={mats.checker} position={[(x + X(4.55)) / 2, deckY + 0.004, 0]} />
      <mesh geometry={geo.box(0.06, deckY - Y(0.94), inner + 0.1, 0.012)} material={mats.graphite} position={[x - 0.012, (deckY + Y(0.94)) / 2, 0]} />
      <group position={[x + 0.02, Y(1.13), 0]} rotation={[0, Math.PI / 2, 0]}>
        <CanvasDecal id="wordmark" width={0.8} height={0.214} draw={drawWordmark} />
      </group>
      <mesh geometry={geo.box(B.x1 - B.x0 + 0.02, low.y1 - low.y0, 2 * (halfW - 0.33), 0.022)} material={mats.paint} position={[(B.x0 + B.x1) / 2 + 0.01, (low.y0 + low.y1) / 2, 0]} />
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.004, low.y1 - low.y0 - 0.03, 0.17, 0)} material={mats.chevron} position={[B.x1 + 0.021, (low.y0 + low.y1) / 2, s * (halfW - 0.43)]} />
          <mesh geometry={geo.box(0.03, 0.05, 0.12, 0.01)} material={mats.steel} position={[B.x1 + 0.02, low.y1 - 0.06, s * 0.16]} />
        </group>
      ))}
      <mesh geometry={geo.box(0.1, Y(0.16), 2 * (halfW - 0.36), 0.02)} material={mats.graphite} position={[B.x1 - 0.1, Y(0.42), 0]} />
    </group>
  );
}

export interface OutriggerHandle {
  /** 0 = stowed, 1 = beams out and jacks on the ground. */
  set(deployed: number): void;
}

const REAR = { hinge: [2.42, 0.82, 0.34] as const, stowed: [2.21, 1.2] as const, arm: 0.72 };

/**
 * Front pair: beams that slide out of the bumper. Rear pair: arms behind the cab that swing
 * back and reach out. First the beams move, then the jacks go down.
 */
export function SlewOutriggers({ ref, L, base }: { ref?: Ref<OutriggerHandle>; L: Layout; base: Slewing['baseM'] }) {
  const mats = useMats();
  const front = useRef<(Group | null)[]>([]);
  const swing = useRef<(Group | null)[]>([]);
  const reach = useRef<(Group | null)[]>([]);
  const jacks = useRef<(Group | null)[]>([]);
  const centre = L.slew!.x;
  const out = base.width / 2;
  const stowedZ = L.halfW - 0.13;
  const drop = L.Y(0.34);

  const hx = L.rearAxle + REAR.hinge[0];
  const [, hy, hz] = REAR.hinge;
  const stow = [L.rearAxle + REAR.stowed[0] - hx, REAR.stowed[1] - hz] as const;
  const work = [centre - base.rear - hx, out - hz] as const;
  const angle = ([dx, dz]: readonly [number, number]) => Math.atan2(-dz, dx);
  const length = ([dx, dz]: readonly [number, number]) => Math.hypot(dx, dz);

  useImperativeHandle(ref, () => ({
    set(deployed) {
      const beams = ease(clamp(deployed / 0.62, 0, 1));
      const down = ease(clamp((deployed - 0.62) / 0.38, 0, 1));
      zs.forEach((s, i) => {
        const f = front.current[i];
        if (f) f.position.z = s * lerp(stowedZ, out, beams);
        const w = swing.current[i];
        if (w) w.rotation.y = s * lerp(angle(stow), angle(work), beams);
        const r = reach.current[i];
        if (r) r.position.x = lerp(length(stow), length(work), beams);
      });
      for (const j of jacks.current) if (j) j.position.y = -drop * down;
    },
  }));

  /** Striped housing with the jack in it; the pad stands at y = drop until it goes down. */
  const jack = (i: number, y: number) => (
    <>
      <mesh geometry={geo.box(0.22, 0.66, 0.22, 0.016)} material={mats.graphite} position={[0, L.Y(0.76) - y, 0]} />
      {zs.map((q) => (
        <group key={q}>
          <mesh geometry={geo.box(0.18, 0.6, 0.004, 0)} material={mats.chevron} position={[0, L.Y(0.76) - y, q * 0.112]} />
          <mesh geometry={geo.box(0.004, 0.6, 0.18, 0)} material={mats.chevron} position={[q * 0.112, L.Y(0.76) - y, 0]} />
        </group>
      ))}
      <group ref={(el) => void (jacks.current[i] = el)} userData={PIVOT}>
        <mesh geometry={geo.cylY0(0.05, 0.6, 20)} material={mats.chrome} position={[0, drop + 0.03 - y, 0]} />
        <mesh geometry={geo.cyl(0.1, 0.17, 0.05, 28)} material={mats.graphite} position={[0, drop + 0.028 - y, 0]} />
      </group>
    </>
  );

  return (
    <group>
      {zs.map((s, i) => (
        <group key={`f${s}`} ref={(el) => void (front.current[i] = el)} userData={PIVOT} position={[centre + base.front, 0, s * stowedZ]}>
          <mesh geometry={geo.box(0.17, 0.2, 1.1, 0.012)} material={mats.blackGloss} position={[0, L.Y(0.74), -s * 0.56]} />
          {jack(i, 0)}
        </group>
      ))}
      {zs.map((s, i) => (
        <group key={`r${s}`} ref={(el) => void (swing.current[i] = el)} userData={PIVOT} position={[hx, hy, s * hz]}>
          <mesh geometry={geo.cylY0(0.1, 0.3, 24)} material={mats.graphite} position={[0, -0.15, 0]} />
          <mesh geometry={geo.box(REAR.arm, 0.24, 0.2, 0.014)} material={mats.graphite} position={[REAR.arm / 2, 0, 0]} />
          <group ref={(el) => void (reach.current[i] = el)} userData={PIVOT}>
            <mesh geometry={geo.box(1.75, 0.18, 0.15, 0.01)} material={mats.blackGloss} position={[-0.875, 0, 0]} />
            {jack(2 + i, hy)}
          </group>
        </group>
      ))}
    </group>
  );
}
