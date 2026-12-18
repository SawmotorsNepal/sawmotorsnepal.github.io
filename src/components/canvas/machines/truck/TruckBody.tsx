import type { ReactNode } from 'react';
import { Beacon, CabShell, Dashboard, Levers, Mirror, OperatorSeat, SteeringColumn, Tube, WorkLamp } from '../../parts/Cabin';
import { CanvasDecal, drawPlainLogo, drawTag, drawTicks, drawWordmark } from '../../parts/CanvasDecals';
import { along, Bolts, GrabLoop, Louvres } from '../../parts/Details';
import { arcPoints, geo, plate, rimGeometry, hubGeometry, sheet, tyreGeometry, type Corner, type V3 } from '../../parts/geometry';
import { FORMA_ORANGE, useMats } from '../../parts/MachineMaterials';
import { Strut } from '../../parts/Strut';
import { BOOM, F, STACK, TRUCK } from './truckLayout';
import { piece } from '../../explorer/piece';

/**
 * Bodywork of the FETC 800, after the photos of its leaflet. Truck space: x forward from the
 * slewing centre, y up, z to the right (see truckLayout.ts). `F(d)` is d metres behind the front.
 */

const zs = [1, -1] as const;
const at = (points: readonly Corner[]): Corner[] => points.map(([d, y, r]): Corner => [F(d), y, r]);

/** Flat panel with a decal on one side of the truck; text always reads from outside. */
function Side({ x, y, z, side, children }: { x: number; y: number; z: number; side: 1 | -1; children: ReactNode }) {
  return (
    <group position={[x, y, side * z]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
      {children}
    </group>
  );
}

/** Torsion-proof black chassis: frame, deck with its orange edge, mudguards, tanks, outrigger boxes. */
export function Chassis() {
  const mats = useMats();
  const { deck, halfW, rear, axles, tyre, jacks } = TRUCK;
  const R = tyre.diameterM / 2;
  const deckFront = F(2.05);
  const length = deckFront - rear;
  const mid = (deckFront + rear) / 2;
  /** Mudguard over a pair of axles. */
  const guard = (a: number, b: number): Corner[] => [...arcPoints(a, R, R + 0.12, 20, 90, 8), ...arcPoints(b, R, R + 0.12, 90, 165, 8)];
  return (
    <group>
      <mesh geometry={geo.box(F(0.6) - rear, 0.46, 0.96, 0.02)} material={mats.graphite} position={[(F(0.6) + rear) / 2, 1.2, 0]} />
      <mesh geometry={geo.box(length, 0.3, 1.5, 0.02)} material={mats.graphite} position={[mid, deck - 0.2, 0]} />
      {/* deck: tread plate between edge beams */}
      <mesh geometry={geo.box(length, 0.03, halfW * 2 - 0.08, 0.006)} material={mats.checker} position={[mid, deck - 0.02, 0]} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * halfW]}>
          <mesh geometry={geo.box(length, 0.2, 0.06, 0.012)} material={mats.graphite} position={[mid, deck - 0.1, -s * 0.03]} />
          <mesh geometry={geo.box(length - 0.06, 0.034, 0.006, 0)} material={mats.reflector} position={[mid, deck - 0.035, s * 0.003]} />
          {[F(2.5), F(5.0), 1.6, -0.4, -2.6].map((x) => (
            <mesh key={x} geometry={geo.box(0.11, 0.03, 0.012, 0.004)} material={mats.beacon} position={[x, deck - 0.035, s * 0.006]} />
          ))}
          {/* brackets under the deck */}
          {[F(3.45), F(4.9), 2.1, 1.3, -0.55, -2.1].map((x) => (
            <mesh key={`br${x}`} geometry={plate([[-0.04, 0], [0.04, 0], [0.03, -0.24], [-0.03, -0.24]], 0.4, { bevel: 0.006 })} material={mats.trim} position={[x, deck - 0.16, -s * 0.24]} />
          ))}
        </group>
      ))}
      {/* mudguards */}
      {zs.map((s) => (
        <group key={`mg${s}`}>
          <mesh geometry={sheet(guard(axles[0], axles[1]), 0.025, 0.5)} material={mats.trim} position={[0, 0, s * (halfW - 0.28)]} />
          <mesh geometry={sheet(guard(axles[2], axles[3]), 0.025, 0.74)} material={mats.trim} position={[0, 0, s * (halfW - 0.38)]} />
          <mesh geometry={geo.box(0.02, 0.5, 0.6, 0.006)} material={mats.trim} position={[axles[3] - R - 0.16, 0.72, s * (halfW - 0.36)]} />
        </group>
      ))}
      {/* axles with their differentials at the rear */}
      <group userData={piece('axles:axles')}>
        {axles.map((x, i) => (
          <group key={x} position={[x, R, 0]}>
            <mesh geometry={geo.box(i < 2 ? 0.18 : 0.26, i < 2 ? 0.2 : 0.26, 1.7, 0.05)} material={mats.graphite} />
            {i > 1 && <mesh geometry={geo.sphere(0.27, 24)} material={mats.graphite} />}
            {zs.map((s) => (
              <group key={s} position={[0, 0.2, s * 0.42]}>
                {[0, 1, 2, 3].map((j) => (
                  <mesh key={j} geometry={geo.box(1.2 - j * 0.2, 0.03, 0.1, 0.008)} material={mats.steel} position={[0, j * 0.035, 0]} />
                ))}
              </group>
            ))}
          </group>
        ))}
      </group>
      <group userData={piece('transmission:propeller-shaft')}>
        <mesh geometry={geo.cylZ(0.05, 4.2, 20)} material={mats.steel} position={[(axles[1] + axles[2]) / 2, 0.92, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>

      {/* outrigger boxes across the chassis, built into it */}
      {[jacks.front + jacks.stagger / 2, jacks.rear + jacks.stagger / 2].map((x, i) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={geo.box(0.92, 0.56, halfW * 2 - 0.1, 0.02)} material={mats.graphite} position={[0, 1.14, 0]} />
          {zs.map((s) => (
            <group key={s} position={[0, 1.14, s * (halfW - 0.04)]}>
              <mesh geometry={geo.box(0.98, 0.62, 0.03, 0.01)} material={mats.blackGloss} />
              <Bolts at={[[-0.45, 0.26, s * 0.016], [0.45, 0.26, s * 0.016], [-0.45, -0.26, s * 0.016], [0.45, -0.26, s * 0.016]]} radius={0.016} />
              {i === 1 && <mesh geometry={geo.box(0.03, 0.1, 0.2, 0.01)} material={mats.tailLight} position={[-0.5, 0.2, -s * 0.16]} />}
            </group>
          ))}
        </group>
      ))}

      {/* hydraulic tank on the left, fuel tank and batteries on the right, ladder */}
      <group position={[1.42, 1.18, -(halfW - 0.3)]} userData={piece('hydraulics:tank')}>
        <mesh geometry={geo.box(1.3, 0.72, 0.56, 0.04)} material={mats.graphite} />
        <mesh geometry={geo.cylY0(0.06, 0.06, 20)} material={mats.steel} position={[0.45, 0.35, 0]} />
        <group position={[0.1, 0.02, -0.282]} rotation={[0, Math.PI, 0]}>
          <CanvasDecal id="ticks" width={0.34} height={0.11} px={512} draw={drawTicks} />
        </group>
        <group position={[0.34, 0.24, -0.282]} rotation={[0, Math.PI, 0]}>
          <CanvasDecal id="tag-hydraulic" width={0.34} height={0.07} px={512} draw={drawTag('HYDRAULIC TANK')} />
        </group>
        <Bolts at={along([-0.58, -0.3, -0.283], [0.58, -0.3, -0.283], 5)} radius={0.014} />
      </group>
      <mesh geometry={geo.cylZ(0.31, 1.2, 36)} material={mats.graphite} position={[1.4, 1.12, halfW - 0.36]} rotation={[0, Math.PI / 2, 0]} />
      {[-0.35, 0.35].map((o) => (
        <mesh key={o} geometry={geo.cylZ(0.318, 0.05, 36)} material={mats.steel} position={[1.4 + o, 1.12, halfW - 0.36]} rotation={[0, Math.PI / 2, 0]} />
      ))}
      {[0, 0.2].map((o) => (
        <Strut key={o} from={[2.14 + o, 0.62, -(halfW - 0.02)]} to={[2.14 + o, deck + 0.3, -(halfW - 0.02)]} radius={0.014} material={mats.trim} />
      ))}
      {[0.66, 0.94, 1.22, 1.5].map((y) => (
        <mesh key={y} geometry={geo.box(0.22, 0.025, 0.08, 0.006)} material={mats.steel} position={[2.24, y, -(halfW - 0.04)]} />
      ))}
      {zs.map((s) => (
        <GrabLoop key={`gl${s}`} position={[F(4.9), deck, s * 0.9]} width={0.3} height={0.2} />
      ))}
      {/* tail: lamps, bumper bar, hazard boards */}
      <mesh geometry={geo.box(0.06, 0.16, halfW * 2 - 0.2, 0.015)} material={mats.graphite} position={[rear, 0.86, 0]} />
      {zs.map((s) => (
        <group key={`tl${s}`} position={[rear - 0.02, 1.5, s * (halfW - 0.28)]} userData={piece('electrical:tail-lamps')}>
          <mesh geometry={geo.box(0.05, 0.13, 0.4, 0.012)} material={mats.trim} />
          <mesh geometry={geo.box(0.02, 0.09, 0.16, 0.006)} material={mats.tailLight} position={[-0.026, 0, s * 0.09]} />
          <mesh geometry={geo.box(0.02, 0.09, 0.12, 0.006)} material={mats.reflector} position={[-0.026, 0, -s * 0.09]} />
        </group>
      ))}
    </group>
  );
}

/** Road cab: white body with raked windscreen and black belt, black bumper, seats for two. */
export function DriverCab({ beacon }: { beacon: boolean }) {
  const mats = useMats();
  const half = 1.24;
  const lean = (s: 1 | -1, post: number) => [1, s * (half - post / 2), 3, s * (half - 0.07 - post / 2)] as const;
  const taper = [1, half - 0.03, 3, half - 0.1] as const;
  const outline = at([[2.0, 1.0, 0.03], [0.2, 1.0, 0.05], [0.12, 1.3, 0.04], [0.2, 1.74, 0.03], [0.7, 2.74, 0.06], [0.95, 2.9, 0.12], [1.88, 2.94, 0.1], [2.0, 2.78, 0.05]]);
  const door = at([[1.32, 1.84, 0.04], [0.5, 1.84, 0.04], [0.83, 2.56, 0.05], [1.32, 2.6, 0.04]]);
  const quarter = at([[1.86, 2.02, 0.04], [1.44, 1.86, 0.04], [1.44, 2.6, 0.04], [1.8, 2.62, 0.05]]);
  const belt = at([[1.9, 1.86, 0.02], [1.9, 1.72, 0.05], [1.36, 1.62, 0.03], [0.34, 1.44, 0.02], [0.24, 1.76, 0.02], [0.44, 1.8, 0.02]]);
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={plate(outline, 0.06, { bevel: 0.016, holes: [door, quarter], lean: lean(s, 0.06) })} material={mats.paint} />
          {[door, quarter].map((w, i) => (
            <mesh key={i} geometry={plate(w, 0.008, { bevel: 0, lean: lean(s, 0.05) })} material={mats.glass} renderOrder={1} />
          ))}
          {/* black belt under the windows and door pillar */}
          <mesh geometry={plate(belt, 0.012, { bevel: 0.003, lean: lean(s, -0.008) })} material={mats.blackGloss} />
          <mesh geometry={plate(at([[1.44, 1.84], [1.32, 1.84], [1.32, 2.64], [1.44, 2.66]]), 0.012, { bevel: 0.003, lean: lean(s, -0.008) })} material={mats.blackGloss} />
          {/* door seams, handle, steps */}
          {[1.36, 0.36].map((d) => (
            <mesh key={d} geometry={geo.box(0.01, d > 1 ? 0.62 : 0.42, 0.01, 0)} material={mats.trim} position={[F(d), d > 1 ? 1.34 : 1.24, s * (half - 0.004)]} />
          ))}
          <mesh geometry={geo.box(0.2, 0.07, 0.03, 0.02)} material={mats.trim} position={[F(1.16), 1.52, s * (half - 0.002)]} />
          <Side x={F(0.86)} y={1.2} z={half + 0.002} side={s}>
            <CanvasDecal id="wordmark" width={0.46} height={0.123} draw={drawWordmark} />
          </Side>
          <mesh geometry={geo.box(0.62, 0.05, 0.16, 0.01)} material={mats.checker} position={[F(0.95), 0.72, s * (half - 0.04)]} />
          <mesh geometry={geo.box(0.12, 0.05, 0.02, 0.006)} material={mats.reflector} position={[F(0.5), 0.92, s * (half + 0.03)]} />
          {/* mirrors on their arms */}
          <Tube points={[[F(0.5), 2.62, s * (half - 0.1)], [F(0.3), 2.64, s * (half + 0.14)], [F(0.3), 1.98, s * (half + 0.16)], [F(0.44), 1.94, s * (half - 0.02)]]} radius={0.012} />
          <Mirror position={[F(0.32), 2.38, s * (half + 0.19)]} height={0.4} width={0.2} yaw={s * 0.15} />
          <Mirror position={[F(0.32), 2.06, s * (half + 0.19)]} height={0.2} width={0.2} yaw={s * 0.15} />
          {/* black mudguard panel between cab and deck */}
          <mesh geometry={plate(at([[2.36, 0.9], [1.96, 0.9], [1.96, 1.96], [2.1, 2.1]]), 0.05, { bevel: 0.012 })} material={mats.trim} position={[0, 0, s * (half - 0.02)]} />
        </group>
      ))}
      {/* windscreen with its black frame, dash edge and wipers */}
      <mesh geometry={sheet(at([[0.21, 1.76], [0.34, 2.02], [0.5, 2.34], [0.68, 2.7]]), 0.01, 2, { taper })} material={mats.glass} renderOrder={1} />
      {zs.map((s) => (
        <mesh key={`ap${s}`} geometry={plate(at([[0.17, 1.72], [0.26, 1.72], [0.78, 2.76], [0.68, 2.76]]), 0.07, { bevel: 0.014, lean: lean(s, 0.07) })} material={mats.blackGloss} />
      ))}
      <mesh geometry={sheet(at([[0.14, 1.62], [0.22, 1.79]]), 0.03, 2, { taper })} material={mats.blackGloss} />
      <mesh geometry={sheet(at([[0.64, 2.64], [0.76, 2.8]]), 0.04, 2, { taper })} material={mats.blackGloss} />
      {[-0.55, 0.1, 0.62].map((z) => (
        <Strut key={z} from={[F(0.16), 1.74, z] as V3} to={[F(0.33), 2.06, z + 0.36] as V3} radius={0.009} material={mats.trim} />
      ))}
      {/* front panel below it: white shell, black grille with the lettering */}
      <mesh geometry={sheet(at([[0.2, 1.0], [0.11, 1.3], [0.15, 1.64]]), 0.05, 2, { taper })} material={mats.paint} />
      <group position={[F(0.085), 1.42, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={geo.box(0.8, 0.22, 0.03, 0.03)} material={mats.blackGloss} />
        <group position={[0, 0, 0.018]}>
          <CanvasDecal id="plain-orange" width={0.56} height={0.15} draw={drawPlainLogo(FORMA_ORANGE)} />
        </group>
      </group>
      {zs.map((s) => (
        <mesh key={`gr${s}`} geometry={geo.box(0.03, 0.24, 0.08, 0.012)} material={mats.trim} position={[F(0.12), 1.36, s * 0.92]} />
      ))}
      {/* roof, floor, rear wall */}
      <mesh geometry={sheet(at([[0.72, 2.76], [0.95, 2.91], [1.4, 2.945], [1.9, 2.945], [2.0, 2.8]]), 0.04, 2, { taper })} material={mats.paint} />
      <mesh geometry={sheet(at([[1.99, 2.8], [1.99, 1.0]]), 0.04, 2, { taper })} material={mats.paint} />
      <mesh geometry={geo.box(1.75, 0.07, half * 2 - 0.1, 0.02)} material={mats.graphite} position={[F(1.08), 1.06, 0]} />
      {/* bumper and underside */}
      <mesh geometry={plate(at([[2.2, 0.66, 0.05], [0.62, 0.5, 0.08], [0.04, 0.74, 0.06], [0.0, 1.06, 0.05], [0.24, 1.12, 0.04], [2.2, 1.06]]), half * 2 + 0.06, { bevel: 0.03 })} material={mats.graphite} />
      {zs.map((s) => (
        <group key={`hl${s}`} position={[F(0.03), 0.9, s * (half - 0.26)]} userData={piece('electrical:head-lamps')}>
          <mesh geometry={geo.box(0.06, 0.24, 0.5, 0.03)} material={mats.trim} position={[0.02, 0, 0]} />
          <mesh geometry={geo.box(0.02, 0.15, 0.17, 0.02)} material={mats.lamp} position={[0.05, 0.01, -s * 0.1]} />
          <mesh geometry={geo.box(0.02, 0.15, 0.14, 0.02)} material={mats.lamp} position={[0.05, 0.01, s * 0.08]} />
          <mesh geometry={geo.box(0.02, 0.15, 0.07, 0.02)} material={mats.reflector} position={[0.05, 0.01, s * 0.2]} />
        </group>
      ))}
      <mesh geometry={geo.box(0.06, 0.2, 0.9, 0.02)} material={mats.trim} position={[F(0.02), 0.88, 0]} />
      {/* clearance lamps, antenna, beacon */}
      {zs.map((s) => (
        <mesh key={`cl${s}`} geometry={geo.cylY0(0.04, 0.06, 16)} material={mats.reflector} position={[F(0.86), 2.88, s * 0.84]} />
      ))}
      <Strut from={[F(0.8), 2.86, 1.0]} to={[F(0.74), 3.26, 1.04]} radius={0.006} material={mats.trim} />
      <Beacon position={[F(1.5), 2.94, -0.72]} on={beacon} />
      {/* driver on the right, co-driver on the left */}
      {zs.map((s) => (
        <OperatorSeat key={`st${s}`} position={[F(1.42), 1.1, s * 0.62]} height={0.5} />
      ))}
      <mesh geometry={plate(at([[0.28, 1.2, 0.04], [0.5, 1.2, 0.04], [0.6, 1.66, 0.06], [0.3, 1.74, 0.05]]), half * 2 - 0.24, { bevel: 0.02 })} material={mats.interior} />
      <group userData={piece('steering:wheel')}>
        <SteeringColumn position={[F(0.66), 1.36, 0.62]} length={0.42} tilt={0.62} radius={0.22} />
      </group>
    </group>
  );
}

/** White cover over the engine, the stack and the air cleaner behind the cab, the spare wheel on the deck. */
export function EngineCover() {
  const mats = useMats();
  const { deck, tyre } = TRUCK;
  const half = 0.98;
  const R = tyre.diameterM / 2;
  return (
    <group>
      <mesh geometry={plate(at([[3.95, deck, 0.02], [2.1, deck, 0.02], [2.1, 2.38, 0.05], [3.42, 2.38, 0.08], [3.95, 2.02, 0.05]]), half * 2, { bevel: 0.025 })} material={mats.paint} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * half]}>
          <mesh geometry={plate(at([[3.86, 1.95, 0.02], [2.62, 1.95], [3.06, 2.26, 0.02], [3.4, 2.28, 0.03]]), 0.012, { bevel: 0.003 })} material={mats.trim} />
          <mesh geometry={geo.box(1.78, 0.008, 0.006, 0)} material={mats.trim} position={[F(3.02), deck + 0.06, s * 0.002]} />
          <Louvres position={[F(2.36), 2.1, s * 0.004]} width={0.34} height={0.34} slats={8} rotation={[0, s > 0 ? 0 : Math.PI, 0]} />
        </group>
      ))}
      <group userData={piece('cooling:air-cleaner')}>
        {/* air cleaner and stack between cab and cover */}
        <mesh geometry={geo.cylZ(0.17, 0.62, 32)} material={mats.graphite} position={[F(2.28), 2.6, 0.5]} />
        <mesh geometry={geo.cylY0(0.07, 0.3, 20)} material={mats.trim} position={[F(2.28), 2.62, 0.92]} />
        <mesh geometry={geo.cyl(0.14, 0.14, 0.09, 28)} material={mats.blackGloss} position={[F(2.28), 2.95, 0.92]} />
      </group>
      {/* spare wheel, upright on the deck beside the boom */}
      <group position={[F(4.62), deck + R, -0.72]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={tyreGeometry(tyre.diameterM, tyre.widthM, 'block', 0.52)} material={mats.rubber} />
        <mesh geometry={rimGeometry(tyre.diameterM, tyre.widthM, 0.52)} material={mats.rim} />
        <mesh geometry={hubGeometry(tyre.diameterM, tyre.widthM)} material={mats.graphite} />
      </group>
      <mesh geometry={plate([[-0.3, 0], [0.3, 0], [0.12, 0.3], [-0.12, 0.3]], 0.3, { bevel: 0.01 })} material={mats.trim} position={[F(4.62), deck - 0.01, -0.5]} />
      <Strut from={[F(4.62), deck + 0.1, -0.5]} to={[F(4.62), deck + R, -0.62]} radius={0.03} material={mats.trim} />
    </group>
  );
}

/** The stack itself stands in world space, where the running engine feeds it. */
export function ExhaustStack() {
  const mats = useMats();
  const [x, y, z] = STACK.base;
  return (
    <group position={[x, y, z]}>
      <mesh geometry={geo.cylY0(0.1, 0.6, 28)} material={mats.graphite} position={[0, 0, 0]} />
      <mesh geometry={geo.cylY0(0.055, STACK.height, 24)} material={mats.blackGloss} />
      <mesh geometry={geo.torus(0.1, 0.055, Math.PI / 2)} material={mats.blackGloss} position={[0.1, STACK.height, 0]} rotation={[0, Math.PI, 0]} />
      <mesh geometry={geo.cylZ(0.055, 0.07, 24)} material={mats.blackGloss} position={[0.13, STACK.height + 0.1, 0]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={geo.cylZ(0.045, 0.004, 24)} material={mats.trim} position={[0.167, STACK.height + 0.1, 0]} rotation={[0, Math.PI / 2, 0]} />
    </group>
  );
}

/** Ring with its bolts, fixed to the chassis. */
export function SlewRing() {
  const mats = useMats();
  const { deck } = TRUCK;
  return (
    <group position={[0, deck, 0]}>
      <mesh geometry={geo.cylY0(0.94, 0.05, 64)} material={mats.graphite} />
      <mesh geometry={geo.cylY0(0.82, 0.17, 64)} material={mats.blackGloss} />
      {Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2).map((a) => (
        <mesh key={a} geometry={geo.cylY0(0.018, 0.03, 6)} material={mats.steel} position={[Math.cos(a) * 0.885, 0.05, Math.sin(a) * 0.885]} />
      ))}
    </group>
  );
}

/** Everything painted that turns: frame with the boom cheeks, body panels, counterweight, winch deck. */
export function Superstructure() {
  const mats = useMats();
  const { tail, tailHalfW, tailUnderside, deck } = TRUCK;
  const [px, py] = BOOM.pivot;
  const base = deck + 0.17;
  const cheek: Corner[] = [
    [1.05, base, 0.04], [1.08, base + 0.24, 0.08], [0.6, base + 0.62, 0.2], [-0.4, 2.98, 0.3], [-1.28, py + 0.3, 0.16], [-1.72, py + 0.34, 0.14],
    [-2.05, 3.2, 0.1], [-3.7, 3.14, 0.04], [-3.7, 2.62, 0.04], [-2.5, 2.5, 0.2], [-1.35, base, 0.1],
  ];
  // Cut-outs as in the side view: the frame is open between boom pin and counterweight
  const holes: Corner[][] = [
    [[-0.5, 2.5, 0.06], [-0.2, 2.36, 0.06], [-0.2, 2.62, 0.06], [-0.5, 2.78, 0.06]],
    [[-1.0, 2.56, 0.06], [-0.68, 2.42, 0.06], [-0.68, 2.86, 0.06], [-1.0, 3.02, 0.06]],
    [[-2.9, 2.72, 0.05], [-2.36, 2.68, 0.05], [-2.36, 2.98, 0.05], [-2.9, 2.98, 0.05]],
    [[-3.5, 2.74, 0.05], [-3.1, 2.73, 0.05], [-3.1, 2.98, 0.05], [-3.5, 2.98, 0.05]],
  ];
  // Seen from above: the rear face follows the tail radius
  const weight: Corner[] = [[-3.44, -tailHalfW, 0.05], [-3.44, tailHalfW, 0.05], ...arcPoints(0, 0, tail, 180 - 17.9, 180 + 17.9, 14)];
  const panelZ = 1.39;
  return (
    <group>
      <mesh geometry={plate([[1.12, -0.62], [1.12, 0.62], [0.5, 1.38], [-0.9, 1.38], [-1.5, 0.6], [-1.5, -0.6], [-0.9, -1.02], [0.4, -1.02]], 0.07, { bevel: 0.012 })} material={mats.paint} position={[0, base + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.45]}>
          <mesh geometry={plate(cheek, 0.06, { bevel: 0.012, holes })} material={mats.paint} />
          <mesh geometry={plate(arcPoints(px, py, 0.22, 0, 360, 28), 0.1, { bevel: 0.012 })} material={mats.paint} />
          <mesh geometry={plate(arcPoints(BOOM.liftBase[0], BOOM.liftBase[1], 0.15, 0, 360, 24), 0.1, { bevel: 0.01 })} material={mats.paint} />
          <Bolts at={arcPoints(px, py, 0.17, 0, 300, 5).map(([x, y]): V3 => [x, y, s * 0.052])} radius={0.016} />
        </group>
      ))}
      <mesh geometry={geo.cylZ(0.1, 1.06, 32)} material={mats.blackGloss} position={[px, py, 0]} />
      <mesh geometry={geo.cylZ(0.09, 1.04, 32)} material={mats.blackGloss} position={[BOOM.liftBase[0], BOOM.liftBase[1], 0]} />
      <mesh geometry={plate([[-1.5, base], [-1.35, base], [-2.5, 2.52], [-3.66, 2.64], [-3.66, 2.56], [-2.54, 2.42]], 0.86, { bevel: 0.006 })} material={mats.paint} />

      {/* left side: smooth body panel behind the crane cab, black sweep below it */}
      <mesh geometry={plate([[-0.8, 2.14], [-2.3, 2.14, 0.06], [-2.86, 2.6, 0.06], [-3.5, 2.6], [-3.5, 3.16, 0.04], [-0.8, 3.26, 0.04]], 0.05, { bevel: 0.014 })} material={mats.paint} position={[0, 0, -panelZ]} />
      <mesh geometry={plate([[0.66, 1.98], [0.66, 2.1], [-2.28, 2.1, 0.06], [-2.84, 2.55, 0.06], [-4.1, 2.55], [-4.1, 2.42], [-2.98, 2.42, 0.06], [-2.42, 1.98, 0.06]], 0.06, { bevel: 0.01 })} material={mats.blackGloss} position={[0, 0, -panelZ]} />
      <mesh geometry={geo.box(2.66, 0.04, 0.86, 0.012)} material={mats.paint} position={[-2.14, 3.2, -0.92]} rotation={[0, 0, 0.036]} />
      <Side x={-3.08} y={2.9} z={panelZ + 0.028} side={-1}>
        <CanvasDecal id="wordmark" width={0.66} height={0.176} draw={drawWordmark} />
      </Side>
      <mesh geometry={geo.box(0.01, 0.98, 0.006, 0)} material={mats.trim} position={[-1.62, 2.66, -(panelZ + 0.026)]} />
      <mesh geometry={geo.box(0.03, 0.09, 0.02, 0.006)} material={mats.trim} position={[-1.5, 2.6, -(panelZ + 0.028)]} />
      <mesh geometry={plate([[-0.84, 2.05], [-2.36, 2.05], [-2.9, 2.56], [-0.84, 2.56]], 0.78, { bevel: 0.01 })} material={mats.graphite} position={[0, 0, -0.9]} />

      {/* right side stays open: oil cooler and valve block on the platform */}
      <group position={[-1.6, 2.72, 0.86]}>
        <mesh geometry={geo.box(0.9, 0.62, 0.34, 0.02)} material={mats.graphite} />
        <Louvres position={[0, 0, 0.175]} width={0.76} height={0.5} slats={9} />
      </group>
      <group position={[-0.5, 2.24, 0.82]}>
        <mesh geometry={geo.box(0.62, 0.24, 0.26, 0.02)} material={mats.graphite} />
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} geometry={geo.cylY0(0.016, 0.14, 10)} material={mats.steel} position={[-0.22 + i * 0.145, 0.1, 0]} />
        ))}
      </group>

      {/* counterweight */}
      <mesh geometry={plate(weight, 0.7, { bevel: 0.02 })} material={mats.paint} position={[0, tailUnderside + 0.35, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      <group position={[-tail - 0.004, tailUnderside + 0.36, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <CanvasDecal id="wordmark" width={1.0} height={0.267} draw={drawWordmark} />
      </group>
      {zs.map((s) => (
        <group key={`hz${s}`}>
          <mesh geometry={geo.box(0.004, 0.6, 0.34, 0)} material={mats.chevron} position={[-Math.sqrt(tail * tail - 1.06 * 1.06) - 0.012, tailUnderside + 0.35, s * 1.06]} rotation={[0, s * 0.256, 0]} />
          <mesh geometry={geo.cylY0(0.035, 0.07, 16)} material={mats.tailLight} position={[-3.86, 3.1, s * 1.1]} />
        </group>
      ))}
      {/* platform under the winches */}
      <mesh geometry={geo.box(1.9, 0.06, 1.0, 0.012)} material={mats.paint} position={[-2.95, 3.17, 0]} />
    </group>
  );
}

/** The two black winches on the tail. `drum` gets the rotating part of the main one. */
export function WinchFrame({ x }: { x: number }) {
  const mats = useMats();
  return (
    <group position={[x, 3.54, 0]}>
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.43]}>
          <mesh geometry={plate([...arcPoints(0, 0, 0.36, -20, 200, 20), [-0.3, -0.36, 0.02], [0.3, -0.36, 0.02]], 0.05, { bevel: 0.01 })} material={mats.blackGloss} />
          <Bolts at={[0, 1, 2, 3, 4, 5, 6, 7].map((i): V3 => [Math.cos(i * 0.785) * 0.24, Math.sin(i * 0.785) * 0.24, s * 0.026])} radius={0.016} />
        </group>
      ))}
      <mesh geometry={geo.cylZ(0.15, 0.3, 28)} material={mats.graphite} position={[0, 0, 0.6]} />
      <mesh geometry={geo.box(0.16, 0.2, 0.14, 0.02)} material={mats.graphite} position={[0.04, -0.02, 0.78]} />
    </group>
  );
}

/** Crane operator's cab on the left of the boom: panoramic glass, joysticks, guard rails on the roof. */
export function OperatorCab() {
  const mats = useMats();
  const w = 0.46;
  return (
    <group position={[0, 0, -0.96]}>
      <CabShell
        outline={[[-0.8, 2.1, 0.03], [0.6, 2.1, 0.04], [0.7, 2.5, 0.05], [0.66, 3.02, 0.08], [0.4, 3.56, 0.12], [-0.68, 3.62, 0.08], [-0.8, 3.46, 0.05]]}
        windows={[
          [[0.0, 2.52, 0.04], [0.6, 2.52, 0.04], [0.565, 3.0, 0.06], [0.34, 3.46, 0.06], [0.0, 3.5, 0.04]],
          [[-0.1, 2.52, 0.04], [-0.1, 3.5, 0.04], [-0.64, 3.53, 0.05], [-0.71, 3.42, 0.04], [-0.71, 2.98, 0.06], [-0.34, 2.52, 0.06]],
        ]}
        infill={[[[-0.76, 2.13, 0.02], [0.58, 2.13, 0.03], [0.655, 2.46, 0.03], [-0.4, 2.46, 0.04], [-0.76, 2.88, 0.03]]]}
        halfWidth={[2, w, 3.6, w - 0.02]}
        post={0.05}
        glazing={[[[0.64, 2.2], [0.69, 2.5], [0.655, 3.02], [0.42, 3.52]], [[-0.8, 2.9], [-0.79, 3.42]]]}
      />
      <mesh geometry={sheet([[0.42, 3.55], [-0.66, 3.6], [-0.79, 3.45]], 0.045, w * 2 - 0.02)} material={mats.trim} />
      <mesh geometry={sheet([[-0.79, 2.94], [-0.79, 2.1]], 0.04, w * 2 - 0.02)} material={mats.paint} />
      <mesh geometry={geo.box(1.36, 0.06, w * 2 - 0.04, 0.012)} material={mats.graphite} position={[-0.1, 2.13, 0]} />
      {/* lettering and handle on the door */}
      <Side x={0.28} y={2.3} z={w + 0.012} side={-1}>
        <CanvasDecal id="wordmark" width={0.4} height={0.107} draw={drawWordmark} />
      </Side>
      <mesh geometry={geo.box(0.03, 0.14, 0.02, 0.006)} material={mats.trim} position={[-0.05, 2.36, -(w + 0.012)]} />
      {/* guard rails over the roof */}
      {[-0.36, -0.12, 0.12, 0.36].map((z) => (
        <Tube key={z} points={[[-0.66, 3.6, z], [-0.62, 3.74, z], [0.3, 3.72, z], [0.46, 3.58, z]]} radius={0.011} />
      ))}
      {[-0.6, -0.16, 0.28].map((x) => (
        <Strut key={x} from={[x, 3.74, -0.38]} to={[x, 3.74, 0.38]} radius={0.011} material={mats.trim} />
      ))}
      <WorkLamp position={[0.46, 3.66, -0.3]} pitch={-0.35} size={[0.08, 0.1, 0.15]} />
      <Mirror position={[0.7, 3.1, -(w + 0.1)]} height={0.24} width={0.16} yaw={-0.2} />
      <Strut from={[0.66, 3.18, -w] as V3} to={[0.7, 3.18, -(w + 0.1)] as V3} radius={0.01} material={mats.trim} />
      {/* operator's place: seat, two joysticks, safe load indicator */}
      <OperatorSeat position={[-0.3, 2.16, 0]} height={0.5} />
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.42, 0.14, 0.12, 0.03)} material={mats.interior} position={[-0.1, 2.78, s * 0.31]} />
          <Levers at={[[0.04, 2.85, s * 0.31]]} height={0.13} lean={-0.12} />
        </group>
      ))}
      <Dashboard position={[0.42, 2.62, 0.2]} width={0.36} />
      <mesh geometry={geo.box(0.2, 0.05, 0.3, 0.02)} material={mats.interior} position={[0.34, 2.2, -0.08]} rotation={[0, 0, 0.5]} />
    </group>
  );
}

