import { arcPoints, geo, plate, sheet, type Corner, type V3 } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { CanvasDecal, drawAcCabin, drawFourByFour, drawPanel, drawTicks, drawWordmark } from '../../parts/CanvasDecals';
import { Beacon, CabShell, Dashboard, Levers, Mirror, OperatorSeat, SteeringColumn, Tube } from '../../parts/Cabin';
import { along, Bolts, GrabLoop, Louvres } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import type { Layout } from './craneLayout';
import { piece } from '../../explorer/piece';

/**
 * Painted bodywork of all cranes. Outlines are in leaflet metres (see craneLayout.ts):
 * `L.at([...])` places them, so the numbers can be checked against the printed side view.
 */

const zs = [1, -1] as const;
type Vec = [number, number, number];

/** Counterweight, black centre body, engine hood, rear wheel arches. `fourByFour`: the lettering under the logo. */
export function RearBody({ L, fourByFour = false }: { L: Layout; fourByFour?: boolean }) {
  const mats = useMats();
  const { X, Y, R, arch, ky, kz, halfW, rearAxle, tailK } = L;
  const wheel = (r: number, from: number, to: number, n = 18) => arcPoints(rearAxle, R, r, from, to, n);
  const half = halfW - 0.02;
  const rearFace = X(-1.61);
  return (
    <group>
      {/* chassis between the wheels */}
      <mesh geometry={geo.box(X(1.75) - X(-1.2), L.frameTop - Y(0.4), 0.92 * kz, 0.04)} material={mats.graphite} position={[(X(1.75) + X(-1.2)) / 2, (L.frameTop + Y(0.4)) / 2, 0]} />
      {/* white counterweight, cut out over the rear wheels */}
      <mesh
        geometry={plate(
          [[rearFace, Y(0.66), 0.03], [X(-1.27), Y(0.41), 0.05], [X(-0.9), Y(0.41), 0.03], ...wheel(arch + 0.07, 180 + 8, 92, 14), [X(0.02), Y(1.516)], [rearFace, Y(1.516), 0.04]],
          half * 2,
          { bevel: 0.022 },
        )}
        material={mats.paint}
      />
      {/* black centre body from the arch to the joint */}
      <mesh
        geometry={plate(
          [[X(0.0), Y(1.5)], ...wheel(arch + 0.07, 90, 6, 14), [X(0.84), Y(0.65), 0.04], [X(1.5), Y(0.65), 0.04], [X(1.5), Y(1.34), 0.03], [X(0.72), Y(1.4), 0.1], [X(0.02), Y(1.505)]],
          half * 2 - 0.03,
          { bevel: 0.02 },
        )}
        material={mats.graphite}
      />
      {/* arch liners */}
      {zs.map((s) => (
        <mesh key={`al${s}`} geometry={plate([...wheel(arch + 0.085, -6, 196, 24), ...wheel(arch, 196, -6, 24)], L.dualW + 0.06, { bevel: 0.008 })} material={mats.trim} position={[0, 0, s * (half - L.dualW / 2 - 0.02)]} />
      ))}

      {/* tail: chevrons, logo, lamps, loops */}
      <group position={[rearFace, 0, 0]}>
        {zs.map((s) => (
          <group key={s}>
            <mesh geometry={geo.box(0.004, Y(0.78), 0.34 * kz, 0)} material={mats.chevron} position={[-0.002, Y(1.09), s * (half - 0.2 * kz)]} />
            <mesh geometry={plate([[0.02, Y(0.69)], [0.34 * tailK, Y(0.46)], [0.34 * tailK, Y(1.48)], [0.02, Y(1.48)]], 0.004, { bevel: 0 })} material={mats.chevron} position={[0, 0, s * (half + 0.002)]} />
            <group position={[0.72 * tailK, Y(1.27), s * (half + 0.003)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
              <CanvasDecal id="panel-logo-side" width={0.5 * tailK} height={0.19 * ky} px={512} draw={drawPanel('', { logo: true })} />
            </group>
            {fourByFour && (
              <group position={[0.6 * tailK, Y(1.04), s * (half + 0.003)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
                <CanvasDecal id="4x4" width={0.36} height={0.153} px={512} draw={drawFourByFour} />
              </group>
            )}
            <mesh geometry={plate([[0, 0], [0.07, 0], [0.11, 0.16 * ky], [0.04, 0.16 * ky]], 0.003, { bevel: 0 })} material={mats.trim} position={[1.06 * tailK, Y(1.19), s * (half + 0.002)]} />
            <mesh geometry={geo.box(0.11, 0.055, 0.008, 0.004)} material={mats.reflector} position={[0.28 * tailK, Y(1.47), s * (half + 0.004)]} />
            <GrabLoop position={[0.3 * tailK, Y(1.5), s * 0.86 * kz]} width={0.2} height={0.19 * ky} rotation={[0, 0, 0]} />
            <GrabLoop position={[0.3 * tailK, Y(1.5), s * 0.66 * kz]} width={0.2} height={0.19 * ky} rotation={[0, 0, 0]} />
            <group position={[-0.01, Y(1.42), s * (half - 0.1)]}>
              <mesh geometry={geo.box(0.03, 0.09, 0.15, 0.01)} material={mats.tailLight} />
              <mesh geometry={geo.box(0.026, 0.05, 0.08, 0.008)} material={mats.reflector} position={[0, -0.09, 0]} />
            </group>
            <Bolts axis="x" at={along([-0.004, Y(0.74), s * 0.42 * kz], [-0.004, Y(1.42), s * 0.42 * kz], 4)} radius={0.013} />
          </group>
        ))}
        <group position={[-0.004, Y(1.14), 0]} rotation={[0, -Math.PI / 2, 0]}>
          <CanvasDecal id="wordmark" width={0.62} height={0.165} draw={drawWordmark} />
        </group>
      </group>

      {/* ticks and seams on the black body */}
      {zs.map((s) => (
        <group key={`tk${s}`} position={[0, 0, s * (half - 0.012)]}>
          <group position={[X(1.28), Y(1.0), s * 0.003]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="ticks" width={0.26} height={0.085} px={512} draw={drawTicks} />
          </group>
          <mesh geometry={plate([[0, 0], [0.04, 0], [0.06, 0.085], [0.02, 0.085]], 0.004, { bevel: 0 })} material={mats.reflector} position={[X(1.28) + (s > 0 ? 0.135 : -0.19), Y(1.0) - 0.043, 0.002 * s]} />
          <mesh geometry={geo.box(0.008, Y(0.66), 0.004, 0)} material={mats.trim} position={[X(0.84), Y(1.02), 0]} />
          <Bolts at={[[X(0.92), Y(1.3), 0], [X(1.44), Y(1.27), 0], [X(0.92), Y(0.72), 0], [X(1.44), Y(0.72), 0]]} radius={0.013} />
        </group>
      ))}
      <mesh geometry={geo.cylY0(0.045, 0.05, 24)} material={mats.steel} position={[X(1.0), Y(1.37), 0.86 * kz]} />

      <EngineHood L={L} />
    </group>
  );
}

/** White hood behind the joint: high at the tail, falling forwards, with a black mesh opening. */
function EngineHood({ L }: { L: Layout }) {
  const mats = useMats();
  const { X, Y, kx, ky, kz } = L;
  const w = 1.36 * kz;
  const [sx, sy, sz] = L.stack.base;
  return (
    <group>
      <mesh
        geometry={plate(L.at([[-1.4, 1.5], [0.5, 1.5], [0.5, 1.72, 0.04], [0.42, 1.78, 0.06], [-0.68, 2.08, 0.14], [-1.32, 2.08, 0.07]]), w, { bevel: 0.03 })}
        material={mats.paint}
      />
      {zs.map((s) => (
        <group key={s} position={[0, 0, (s * w) / 2]}>
          <mesh geometry={plate(L.at([[-0.6, 1.56, 0.02], [0.3, 1.56, 0.02], [0.28, 1.66, 0.03], [-0.02, 1.76, 0.1], [-0.6, 1.93, 0.03]]), 0.012, { bevel: 0.003 })} material={mats.trim} />
          {[1.6, 1.66, 1.72].map((y, i) => (
            <mesh key={y} geometry={geo.box((0.86 - i * 0.16) * kx, 0.01, 0.018, 0.003)} material={mats.graphite} position={[X(-0.16 - i * 0.07), Y(y), 0]} />
          ))}
          <Louvres position={[X(-1.02), Y(1.8), 0.002 * s]} width={0.42 * kx} height={0.28 * ky} slats={8} rotation={[0, s > 0 ? 0 : Math.PI, 0]} />
          <mesh geometry={geo.box(0.008, Y(0.5), 0.005, 0)} material={mats.trim} position={[X(-0.7), Y(1.79), 0]} />
          <Bolts at={along([X(-1.3), Y(1.56), 0.004 * s], [X(-0.76), Y(1.56), 0.004 * s], 4)} radius={0.011} />
          <mesh geometry={geo.box(0.09, 0.035, 0.016, 0.006)} material={mats.trim} position={[X(0.4), Y(1.62), 0.004 * s]} />
        </group>
      ))}
      {/* black equipment box in front of the opening (left) */}
      <mesh geometry={geo.box(0.5 * kx, 0.23 * ky, 0.2, 0.02)} material={mats.graphite} position={[X(-0.24), Y(1.62), w / 2 + 0.08]} />
      {/* exhaust stack, bent to the rear */}
      <group position={[sx, sy, sz]} userData={piece('cooling:exhaust')}>
        <mesh geometry={geo.cylY0(0.055, L.stack.height, 24)} material={mats.blackGloss} />
        <mesh geometry={geo.torus(0.1, 0.055, Math.PI / 2)} material={mats.blackGloss} position={[-0.1, L.stack.height, 0]} />
        <mesh geometry={geo.cylZ(0.055, 0.07, 24)} material={mats.blackGloss} position={[-0.13, L.stack.height + 0.1, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.045, 0.004, 24)} material={mats.trim} position={[-0.167, L.stack.height + 0.1, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>
      {/* air pre-cleaner */}
      <group position={L.airCleaner as Vec} userData={piece('cooling:air-cleaner')}>
        <mesh geometry={geo.cylY0(0.055, 0.1, 24)} material={mats.graphite} />
        <mesh geometry={geo.cyl(0.13, 0.105, 0.04, 32)} material={mats.trim} position={[0, 0.11, 0]} />
        <mesh geometry={geo.cyl(0.13, 0.13, 0.06, 32)} material={mats.steel} position={[0, 0.16, 0]} />
        <mesh geometry={geo.cyl(0.08, 0.14, 0.035, 32)} material={mats.graphite} position={[0, 0.208, 0]} />
      </group>
    </group>
  );
}

/** Black front body with checker deck, lamp housings and white bumper. The FEX 360 has a bumper of its own; `foot` is the plate behind the boom tower. */
export function FrontBody({ L, bumper = true, foot = true }: { L: Layout; bumper?: boolean; foot?: boolean }) {
  const mats = useMats();
  const { X, Y, R, arch, kx, ky, kz, halfW, frontAxle } = L;
  const wheel = (r: number, from: number, to: number, n = 18) => arcPoints(frontAxle, R, r, from, to, n);
  const half = halfW - 0.02;
  const z = half - L.dualW / 2 - 0.02;
  const w = L.dualW + 0.06;
  const B = L.bumper;
  const deckY = Y(1.335);
  /** Body over one wheel pair. On the right it runs back to the tower, on the left to the cab. */
  const over = (rear: Corner[]): Corner[] => [...rear, [X(4.74), deckY, 0.03], [X(4.92), Y(1.24), 0.03], [X(5.1), Y(1.235), 0.02], [X(5.1), Y(0.95)], ...wheel(arch + 0.05, 30, 164, 18)];
  return (
    <group>
      {/* chassis and boom tower foot */}
      <mesh geometry={geo.box(X(4.95) - X(2.0), L.frameTop - Y(0.38), 0.8 * kz, 0.04)} material={mats.graphite} position={[(X(4.95) + X(2.0)) / 2, (L.frameTop + Y(0.38)) / 2, -0.1 * kz]} />
      {foot && <mesh geometry={geo.box(0.62 * kx, 0.05, 0.62 * kz, 0.015)} material={mats.paint} position={[X(1.98), Y(1.42), 0]} />}

      <mesh geometry={plate(over([[X(3.62), Y(0.78)], [X(3.88), deckY]]), w, { bevel: 0.018 })} material={mats.graphite} position={[0, 0, z]} />
      <mesh geometry={plate(over([[X(2.78), Y(0.66), 0.05], [X(2.78), deckY, 0.03]]), w, { bevel: 0.018 })} material={mats.graphite} position={[0, 0, -z]} />
      {zs.map((s) => (
        <mesh key={`al${s}`} geometry={plate([...wheel(arch + 0.06, 26, 168, 22), ...wheel(arch - 0.01, 168, 26, 22)], w - 0.02, { bevel: 0.008 })} material={mats.trim} position={[0, 0, s * z]} />
      ))}
      {/* centre deck, falling away between the lamps */}
      <mesh geometry={plate([[X(3.86), Y(1.2)], [X(4.62), Y(1.2)], [X(5.04), Y(0.86)], [X(5.08), Y(0.92)], [X(4.66), deckY, 0.05], [X(3.86), deckY]], 2 * (z - w / 2) + 0.02, { bevel: 0.006 })} material={mats.checker} />
      <mesh geometry={geo.box(X(3.9) - X(2.78), 0.04, half + 0.1 * kz, 0.01)} material={mats.checker} position={[(X(3.9) + X(2.78)) / 2, deckY - 0.005, -(half - 0.1 * kz) / 2]} />
      {zs.map((s) => (
        <mesh key={`dk${s}`} geometry={geo.box(X(4.72) - X(3.9), 0.012, w - 0.06, 0.004)} material={mats.checker} position={[(X(4.72) + X(3.9)) / 2, deckY + 0.004, s * z]} />
      ))}
      <Bolts axis="y" at={along([X(4.5), deckY + 0.006, -0.5 * kz], [X(4.5), deckY + 0.006, 0.5 * kz], 5)} radius={0.013} />

      {/* lamp housings at the corners */}
      {zs.map((s) => (
        <group key={`lh${s}`} position={[X(5.1), Y(1.09), s * (half - 0.32 * kz)]} userData={piece('electrical:lamps')}>
          <mesh geometry={geo.box(0.1, Y(0.25), 0.6 * kz, 0.025)} material={mats.trim} position={[-0.03, 0, 0]} />
          {[-0.075, 0.1].map((o) => (
            <group key={o} position={[0.022, 0, s * o * kz - s * 0.04]}>
              <mesh geometry={geo.box(0.012, 0.13 * ky, 0.155 * kz, 0.01)} material={mats.steel} />
              <mesh geometry={geo.box(0.014, 0.11 * ky, 0.135 * kz, 0.01)} material={mats.lamp} position={[0.003, 0, 0]} />
            </group>
          ))}
          <mesh geometry={geo.box(0.014, 0.13 * ky, 0.07 * kz, 0.01)} material={mats.reflector} position={[0.023, 0, s * 0.235 * kz]} />
        </group>
      ))}

      {bumper && (
        <>
          {/* bumper: white centre, lower ends with chevrons */}
          <mesh geometry={geo.box(B.x1 - B.x0 + 0.02, Y(0.5), 2 * (half - 0.36 * kz), 0.025)} material={mats.paint} position={[(B.x0 + B.x1) / 2 + 0.01, Y(0.7), 0]} />
          {zs.map((s) => (
            <group key={`bp${s}`} position={[0, 0, s * (half - 0.18 * kz)]}>
              <mesh geometry={geo.box(B.x1 - B.x0, B.y1 - B.y0, 0.37 * kz, 0.02)} material={mats.paint} position={[(B.x0 + B.x1) / 2 - 0.02, (B.y0 + B.y1) / 2, 0]} />
              <mesh geometry={geo.box(0.004, B.y1 - B.y0 - 0.03, 0.31 * kz, 0)} material={mats.chevron} position={[B.x1 - 0.018, (B.y0 + B.y1) / 2, s * 0.015]} />
              <mesh geometry={geo.box(0.03, 0.05, 0.09, 0.01)} material={mats.steel} position={[B.x1, Y(0.8), s * 0.1]} />
              <Bolts axis="x" at={[[B.x1 - 0.016, Y(0.8), -s * 0.16 * kz], [B.x1 - 0.016, Y(0.74), -s * 0.16 * kz]]} radius={0.012} />
            </group>
          ))}
          <group position={[B.x1 + 0.022, Y(0.72), 0]} rotation={[0, Math.PI / 2, 0]}>
            <mesh geometry={geo.box(0.62, 0.27 * ky, 0.006, 0.003)} material={mats.paint} />
            <Bolts at={[[-0.285, 0.11 * ky, 0.004], [0.285, 0.11 * ky, 0.004], [-0.285, -0.11 * ky, 0.004], [0.285, -0.11 * ky, 0.004]]} radius={0.009} />
            <group position={[0, 0.02, 0.0045]}>
              <CanvasDecal id="wordmark" width={0.52} height={0.139} draw={drawWordmark} />
            </group>
            <mesh geometry={geo.box(0.13, 0.08, 0.05, 0.012)} material={mats.graphite} position={[0, -Y(0.26), 0.01]} />
            <mesh geometry={geo.cylY0(0.016, 0.12, 14)} material={mats.steel} position={[0, -Y(0.3), 0.04]} />
          </group>
        </>
      )}
      {/* mirrors on stalks */}
      {zs.map((s) => (
        <group key={`mr${s}`} position={[X(4.55), deckY, s * (half - 0.16)]} userData={piece('cabin:mirrors')}>
          <mesh geometry={geo.cylY0(0.012, Y(0.28), 10)} material={mats.trim} />
          <Mirror position={[0, Y(0.36), 0]} height={0.2} width={0.18} yaw={s * 0.2} />
        </group>
      ))}
    </group>
  );
}

/** Tubular guard around a wheel pair (standard equipment): two rails bent back to the body. */
export function WheelGuard({ x0, x1, y, z, side }: { x0: number; x1: number; y: number; z: number; side: 1 | -1 }) {
  return (
    <group>
      {[0, 0.1].map((dy) => (
        <Tube key={dy} points={[[x0, y + dy, side * (z - 0.1)], [x0 + 0.03, y + dy, side * (z + 0.05)], [x1 - 0.03, y + dy, side * (z + 0.05)], [x1, y + dy, side * (z - 0.1)]]} radius={0.013} />
      ))}
      <Tube points={[[x0 + 0.03, y - 0.02, side * (z + 0.05)], [x0 + 0.03, y + 0.12, side * (z + 0.05)]]} radius={0.016} />
      <Tube points={[[x1 - 0.03, y - 0.02, side * (z + 0.05)], [x1 - 0.03, y + 0.12, side * (z + 0.05)]]} radius={0.016} />
    </group>
  );
}

const DOOR_SWEEP: readonly (readonly Corner[])[] = [
  [[2.605, 1.08], [2.7, 0.985], [3.0, 0.93]],
  [[3.11, 0.912], [3.44, 0.862], [3.585, 0.872], [3.67, 0.915]],
];

/**
 * Cab on the right: black frame, curved windscreen, glazed door with a painted lower edge. `ac`
 * adds the cooling unit on the roof and the lettering, `look` the stripes of the FE cranes.
 */
export function CraneCab({ L, beacon, ac, look = 'plain' }: { L: Layout; beacon: boolean; ac: boolean; look?: 'plain' | 'grey' | 'orange' }) {
  const mats = useMats();
  const { X, Y, ky, cabHalfW: w } = L;
  const front: Corner[] = L.at([[3.857, 1.33], [3.86, 1.46], [3.825, 1.63], [3.75, 1.81], [3.63, 1.99], [3.47, 2.13], [3.28, 2.215], [3.1, 2.245]]);
  return (
    <group position={[0, 0, L.cabZ]}>
      <CabShell
        outline={L.at([[2.565, 0.7, 0.02], [3.695, 0.7, 0.03], [3.857, 1.32, 0.04], [3.86, 1.46], [3.825, 1.63], [3.75, 1.81], [3.63, 1.99], [3.47, 2.13], [3.28, 2.215], [3.1, 2.245, 0.05], [2.47, 2.245, 0.07], [2.345, 1.97, 0.06]])}
        windows={[
          L.at([[2.42, 1.9, 0.03], [3.01, 1.9, 0.03], [3.01, 2.185, 0.03], [2.5, 2.185, 0.05]]),
          L.at([[3.1, 1.9, 0.03], [3.61, 1.9, 0.03], [3.5, 2.03], [3.36, 2.12], [3.2, 2.17], [3.1, 2.185, 0.02]]),
          L.at([[2.5, 1.4, 0.03], [3.01, 1.36, 0.03], [3.01, 1.83, 0.03], [2.43, 1.83, 0.03]]),
          L.at([[3.1, 1.38, 0.03], [3.795, 1.38, 0.03], [3.79, 1.48], [3.74, 1.65], [3.655, 1.83, 0.03], [3.1, 1.83, 0.03]]),
          L.at([[2.545, 1.19, 0.02], [3.01, 1.02, 0.02], [3.01, 1.28, 0.03], [2.515, 1.32, 0.03]]),
          L.at([[3.1, 1.02, 0.02], [3.715, 0.99, 0.02], [3.785, 1.3, 0.03], [3.1, 1.3, 0.03]]),
        ]}
        infill={[L.at([[2.62, 0.77, 0.02], [3.01, 0.77, 0.02], [3.01, 0.95, 0.02], [2.56, 1.12, 0.02]]), L.at([[3.1, 0.77, 0.02], [3.66, 0.77, 0.02], [3.7, 0.93, 0.02], [3.1, 0.96, 0.02]])]}
        halfWidth={[0, w, Y(2.3), w - 0.015]}
        post={0.055}
        glazing={[front, L.at([[2.5, 1.25], [2.42, 1.62], [2.36, 1.95]])]}
      />
      {/* roof, rear wall and floor */}
      <mesh geometry={sheet(L.at([[3.14, 2.243], [2.47, 2.243], [2.35, 1.97]]), 0.045, w * 2 - 0.02)} material={mats.trim} />
      <mesh geometry={sheet(L.at([[2.5, 1.27], [2.565, 0.7]]), 0.03, w * 2 - 0.04)} material={mats.trim} />
      <mesh geometry={geo.box(X(3.7) - X(2.55), 0.06, w * 2 - 0.06, 0.015)} material={mats.graphite} position={[(X(3.7) + X(2.55)) / 2, Y(0.73), 0]} />
      <mesh geometry={sheet(L.at([[3.69, 0.72], [3.855, 1.33]]), 0.03, w * 2 - 0.04)} material={mats.graphite} />
      {/* painted sill with the boarding step */}
      <mesh geometry={plate(L.at([[2.66, 0.407, 0.04], [3.61, 0.407, 0.04], [3.665, 0.715], [2.59, 0.715]]), w * 2, { bevel: 0.018 })} material={mats.paint} />
      <mesh geometry={geo.box(0.2, 0.1, 0.012, 0.01)} material={mats.trim} position={[X(3.28), Y(0.5), w]} />
      <mesh geometry={geo.box(0.3, 0.03, 0.12, 0.01)} material={mats.checker} position={[X(3.28), Y(0.43), w + 0.05]} />
      {look !== 'plain' && (
        <group position={[0, 0, w + 0.003]}>
          {/* sweep across the lower edge of the door, interrupted by the door post */}
          {DOOR_SWEEP.map((line, i) => (
            <mesh key={i} geometry={sheet(L.at(line), -0.024, 0.004)} material={mats.trim} />
          ))}
          {look === 'orange' && DOOR_SWEEP.map((line, i) => <mesh key={i} geometry={sheet(L.at(line.map(([x, y]): Corner => [x + 0.006, y - 0.04])), -0.045, 0.004)} material={mats.reflector} />)}
          {/* bar and ticks on the sill */}
          {look === 'grey' && (
            <>
              <mesh geometry={plate(L.at([[2.665, 0.69], [3.07, 0.69], [3.035, 0.605], [2.72, 0.605]]), 0.004, { bevel: 0 })} material={mats.trim} />
              {[3.14, 3.31, 3.43].map((x, i) => (
                <mesh key={x} geometry={plate(L.at([[x + 0.03, 0.69], [x + (i ? 0.1 : 0.13), 0.69], [x + (i ? 0.07 : 0.1), 0.605], [x, 0.605]]), 0.004, { bevel: 0 })} material={i ? mats.trim : mats.pearl} />
              ))}
            </>
          )}
        </group>
      )}
      {/* door furniture */}
      <mesh geometry={geo.box(0.03, 0.1, 0.03, 0.008)} material={mats.trim} position={[X(3.07), Y(1.13), w + 0.018]} />
      <mesh geometry={geo.box(0.1, 0.12, 0.02, 0.01)} material={mats.trim} position={[X(2.72), Y(0.84), w + 0.012]} />
      <Tube points={[[X(3.82), Y(1.36), w + 0.02], [X(3.88), Y(1.42), w + 0.06], [X(3.86), Y(1.62), w + 0.06], [X(3.8), Y(1.68), w + 0.02]]} radius={0.012} />
      <Strut from={[X(3.885), Y(1.34), -0.12]} to={[X(3.74), Y(1.92), 0.2]} radius={0.009} material={mats.trim} />
      <Beacon position={[X(2.62), Y(2.27) + (ac ? 0.14 : 0), w * 0.4]} on={beacon} />
      {ac && (
        <>
          <group position={[X(2.78), Y(2.27) + 0.06, 0]}>
            <mesh geometry={plate([[-0.3, -0.07, 0.02], [0.32, -0.07, 0.02], [0.26, 0.085, 0.04], [-0.27, 0.085, 0.04]], w * 1.55, { bevel: 0.02 })} material={mats.trim} />
            <Louvres position={[0, 0, w * 0.775 + 0.012]} width={0.4} height={0.1} slats={4} />
          </group>
          <group position={[X(2.8), Y(1.345), w + 0.012]}>
            <CanvasDecal id="ac-cabin" width={0.3} height={0.05} px={512} draw={drawAcCabin} />
          </group>
        </>
      )}

      <OperatorSeat position={[X(2.86), Y(0.76), 0]} height={0.46 * ky} />
      <Dashboard position={[X(3.58), Y(1.28), 0]} width={w * 1.5} />
      <mesh geometry={geo.box(0.16, 0.36, 0.3, 0.04)} material={mats.graphite} position={[X(3.62), Y(0.94), 0]} />
      <SteeringColumn position={[X(3.48), Y(1.04), 0]} length={0.4} tilt={0.5} />
      <Levers at={[[X(3.2), Y(1.1), -w * 0.62], [X(3.28), Y(1.1), -w * 0.62], [X(3.36), Y(1.1), -w * 0.62]] as V3[]} />
      <mesh geometry={geo.box(0.34, 0.34 * ky, 0.12, 0.03)} material={mats.graphite} position={[X(3.28), Y(0.93), -w * 0.62]} />
    </group>
  );
}
