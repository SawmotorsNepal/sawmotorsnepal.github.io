import { arcPoints, geo, lathe, plate, sheet, type Corner, type V3 } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { CanvasDecal, drawModel, drawTag, drawWarning, drawWordmark, InstrumentCluster } from '../../parts/CanvasDecals';
import { CabShell, Levers, Mirror, OperatorSeat, SteeringColumn, Tube, WorkLamp } from '../../parts/Cabin';
import { Bolts, GrabLoop, JointPin } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import { AIR_CLEANER, STACK, STACK_HEIGHT, type Layout } from './compactorLayout';
import { piece } from '../../explorer/piece';

const zs = [1, -1] as const;
type Vec = [number, number, number];

/** White rear frame, operator platform, black column, hood and black tail. */
export function RearModule({ L, closedCab }: { L: Layout; closedCab: boolean }) {
  const mats = useMats();
  // The hood of the longer model is stretched towards the tail.
  const tail = (x: number) => -1.23 + ((x + 1.23) * (L.rear + 1.23)) / (-2.85 + 1.23);
  const T = (points: readonly Corner[]): Corner[] => points.map(([x, y, r]): Corner => [tail(x), y, r]);
  return (
    <group>
      {/* lower frame with the round cut-out at the joint */}
      <mesh
        geometry={plate([[0.24, 1.33, 0.02], [0.24, 1.14, 0.04], [0.05, 1.07, 0.1], [-0.12, 0.9, 0.16], [-0.18, 0.7, 0.12], [-0.19, 0.5, 0.02], [-0.72, 0.5, 0.05], [-0.95, 0.62, 0.12], [tail(-2.4), 0.66], [tail(-2.4), 1.36], [-0.8, 1.36]], 1.04, { bevel: 0.02 })}
        material={mats.paint}
      />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.52]}>
          <Grip at={[-0.18, 1.07, 0]} side={s} />
          <Grip at={[-0.51, 0.61, 0]} side={s} />
          <Bolts at={[[-0.64, 0.56, s * 0.004], [-0.26, 0.56, s * 0.004], [-0.64, 1.22, s * 0.004], [0.14, 1.22, s * 0.004]]} radius={0.014} />
        </group>
      ))}
      <group position={[0.12, 1.22, 0.524]}>
        <CanvasDecal id="warning" width={0.07} height={0.105} px={256} draw={drawWarning} />
      </group>

      {/* platform: floor, toe board, seat base, rear wall */}
      <mesh geometry={plate([[-0.88, 1.31, 0.05], [0.42, 1.31, 0.06], [0.62, 1.46, 0.06], [0.665, 1.72, 0.02], [0.63, 1.725, 0.02], [0.575, 1.5, 0.06], [0.4, 1.45, 0.04], [-0.66, 1.45, 0.03], [-0.7, 1.5, 0.04], [-0.7, 2.25, 0.03], [-0.88, 2.25, 0.03]], 1.42, { bevel: 0.02 })} material={mats.paint} />
      <mesh geometry={geo.box(1.02, 0.014, 1.3, 0.004)} material={mats.checker} position={[-0.13, 1.456, 0]} />
      <mesh geometry={geo.box(0.5, 0.3, 0.62, 0.03)} material={mats.paint} position={[-0.44, 1.6, 0]} />
      <group userData={piece('cabin:station')}>
        <OperatorSeat position={[-0.4, 1.74, 0]} height={0.22} />
        <Console />
        <Levers at={[[-0.2, 1.75, 0.36], [-0.28, 1.75, 0.36]]} height={0.24} />
        <mesh geometry={geo.box(0.34, 0.3, 0.12, 0.03)} material={mats.graphite} position={[-0.26, 1.62, 0.36]} />
      </group>
      {zs.map((s) => (
        <group key={`st${s}`}>
          {[0.72, 1.04].map((y) => (
            <group key={y}>
              <mesh geometry={geo.box(0.36, 0.03, 0.15, 0.008)} material={mats.checker} position={[-0.42, y, s * 0.63]} />
              <mesh geometry={geo.box(0.02, 0.09, 0.15, 0.006)} material={mats.graphite} position={[-0.24, y + 0.03, s * 0.63]} />
              <mesh geometry={geo.box(0.02, 0.09, 0.15, 0.006)} material={mats.graphite} position={[-0.6, y + 0.03, s * 0.63]} />
            </group>
          ))}
        </group>
      ))}

      {/* black column with the air duct */}
      <mesh geometry={plate([[-1.24, 1.34], [-0.88, 1.34], [-0.88, 2.25, 0.03], [-1.24, 2.22, 0.03]], 1.12, { bevel: 0.012 })} material={mats.graphite} />
      {zs.map((s) => (
        <Bolts key={`cb${s}`} at={[[-1.18, 2.14, s * 0.563], [-0.94, 2.16, s * 0.563], [-1.18, 1.86, s * 0.563], [-0.94, 1.86, s * 0.563]]} radius={0.012} />
      ))}

      {/* hood: high behind the seat, rounded down to the tail */}
      <mesh geometry={plate([[-1.24, 1.36], [-1.24, 2.215, 0.03], [tail(-2.22), 2.1, 0.3], [tail(-2.62), 1.98, 0.2], [tail(-2.76), 1.62, 0.2], [tail(-2.84), 1.27, 0.03], [tail(-2.42), 1.3, 0.06], [tail(-2.2), 1.36]], 1.1, { bevel: 0.04 })} material={mats.paint} />
      {zs.map((s) => (
        <group key={`hd${s}`} position={[0, 0, s * 0.551]}>
          {/* mesh openings */}
          <mesh geometry={plate(T([[-1.42, 1.76, 0.07], [-1.42, 2.06, 0.07], [-2.24, 1.97, 0.05], [-2.3, 1.9, 0.04], [-2.26, 1.79, 0.05], [-1.6, 1.71, 0.06]]), 0.014, { bevel: 0.004 })} material={mats.trim} />
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} geometry={geo.box(0.008, 0.21 - i * 0.012, 0.018, 0)} material={mats.graphite} position={[tail(-1.52 - i * 0.11), 1.885 - i * 0.004, 0]} rotation={[0, 0, 0.12]} />
          ))}
          <mesh geometry={plate(T([[-2.25, 1.63, 0.02], [-2.7, 1.5, 0.04], [-2.77, 1.32, 0.04], [-2.62, 1.37, 0.03]]), 0.014, { bevel: 0.004 })} material={mats.trim} />
          <mesh geometry={geo.box(0.008, 0.78, 0.006, 0)} material={mats.trim} position={[-1.34, 1.78, 0]} />
          <group position={[tail(-2.06), 1.655, s * 0.004]} rotation={[0, s > 0 ? 0 : Math.PI, s * 0.06]}>
            <CanvasDecal id={`tag-${L.name}`} width={0.36} height={0.1} px={512} draw={drawTag(L.name)} />
          </group>
        </group>
      ))}
      <GrabLoop position={[tail(-2.3), 2.06, 0]} width={0.16} height={0.09} rotation={[0, Math.PI / 2, 0]} />
      {/* radiator grille in the tail of the hood */}
      <mesh geometry={plate([[tail(-2.81), 1.36, 0.02], [tail(-2.735), 1.74, 0.03], [tail(-2.71), 1.74, 0.02], [tail(-2.79), 1.36, 0.02]], 0.8, { bevel: 0.004 })} material={mats.trim} position={[-0.012, 0, 0]} />

      {/* black tail weight with logo, reflectors, lamps, hitch */}
      <mesh geometry={plate([[tail(-2.33), 1.24, 0.05], [tail(-2.36), 0.86, 0.06], [tail(-2.46), 0.62, 0.06], [tail(-2.66), 0.58, 0.04], [L.rear + 0.06, 0.8, 0.05], [L.rear + 0.06, 1.18, 0.06], [L.rear + 0.14, 1.25, 0.05]], 1.98, { bevel: 0.02 })} material={mats.blackGloss} />
      {zs.map((s) => (
        <group key={`tl${s}`}>
          <group position={[(tail(-2.4) + L.rear) / 2 + 0.02, 0.95, s * 0.993]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="wordmark" width={0.36} height={0.096} draw={drawWordmark} />
          </group>
          <mesh geometry={geo.box(0.07, 0.045, 0.004, 0)} material={mats.paint} position={[(tail(-2.4) + L.rear) / 2 + 0.02, 1.17, s * 0.992]} />
          <group position={[L.rear + 0.055, 1.05, s * 0.8]}>
            <mesh geometry={geo.box(0.03, 0.1, 0.2, 0.012)} material={mats.trim} />
            <mesh geometry={geo.box(0.02, 0.07, 0.1, 0.006)} material={mats.tailLight} position={[-0.012, 0, s * 0.04]} />
            <mesh geometry={geo.box(0.02, 0.07, 0.06, 0.006)} material={mats.reflector} position={[-0.012, 0, -s * 0.055]} />
          </group>
          <mesh geometry={geo.box(0.004, 0.2, 0.3, 0)} material={mats.chevron} position={[L.rear + 0.058, 0.9, s * 0.48]} />
          {/* short mudguards behind the tyres */}
          <mesh geometry={sheet(arcPoints(L.rearX, L.tyreR, L.tyreR + 0.07, 146, 84, 14), 0.02, 0.5)} material={mats.graphite} position={[0, 0, s * 0.82]} />
        </group>
      ))}
      <mesh geometry={geo.torus(0.055, 0.018)} material={mats.graphite} position={[L.rear + 0.045, 0.86, 0]} rotation={[Math.PI / 2, 0, 0]} />

      {/* air cleaner and exhaust behind the column */}
      <group position={AIR_CLEANER as Vec} userData={piece('cooling:air-cleaner')}>
        <mesh geometry={geo.cylY0(0.06, 0.08, 24)} material={mats.graphite} />
        <mesh geometry={geo.cyl(0.14, 0.11, 0.04, 36)} material={mats.trim} position={[0, 0.09, 0]} />
        <mesh geometry={geo.cyl(0.14, 0.14, 0.075, 36)} material={mats.steel} position={[0, 0.145, 0]} />
        <mesh geometry={geo.cyl(0.08, 0.15, 0.045, 36)} material={mats.graphite} position={[0, 0.205, 0]} />
        <mesh geometry={geo.sphere(0.022, 12)} material={mats.trim} position={[0, 0.235, 0]} />
      </group>
      <group position={STACK as Vec} userData={piece('cooling:exhaust')}>
        <mesh geometry={geo.cylY0(0.05, STACK_HEIGHT, 24)} material={mats.blackGloss} />
        <mesh geometry={geo.torus(0.09, 0.05, Math.PI * 0.42)} material={mats.blackGloss} position={[-0.09, STACK_HEIGHT, 0]} />
        <mesh geometry={geo.cylZ(0.041, 0.004, 24)} material={mats.trim} position={[-0.067, STACK_HEIGHT + 0.0905, 0]} rotation={[-1.3, Math.PI / 2, 0]} />
      </group>

      <group userData={piece('cabin:roof')}>{closedCab ? <ClosedCab L={L} /> : <Canopy L={L} />}</group>
    </group>
  );
}

/** Recessed black hand grip on the frame. */
function Grip({ at, side }: { at: V3; side: 1 | -1 }) {
  const mats = useMats();
  const [x, y, z] = at;
  return (
    <group position={[x, y, z + side * 0.02]}>
      <mesh geometry={geo.box(0.24, 0.03, 0.03, 0.012)} material={mats.trim} position={[0, 0, side * 0.012]} />
      {zs.map((s) => (
        <mesh key={s} geometry={geo.box(0.03, 0.04, 0.05, 0.01)} material={mats.trim} position={[s * 0.11, 0, -side * 0.005]} />
      ))}
    </group>
  );
}

/** Curved black console with the instrument cluster and the steering wheel. */
function Console() {
  const mats = useMats();
  return (
    <group>
      <mesh geometry={plate([[0.06, 1.45], [0.36, 1.45], [0.42, 1.72, 0.12], [0.4, 2.05, 0.14], [0.28, 2.3, 0.08], [0.16, 2.33, 0.06], [0.07, 2.18, 0.06], [0.14, 1.94, 0.16], [0.14, 1.66, 0.14]], 0.44, { bevel: 0.04 })} material={mats.trim} />
      <group position={[0.098, 2.265, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <group rotation={[-0.62, 0, 0]}>
          <InstrumentCluster width={0.3} height={0.13} />
        </group>
      </group>
      <group position={[0.42, 1.92, 0]} rotation={[0, Math.PI / 2, 0]}>
        <CanvasDecal id="wordmark" width={0.26} height={0.069} draw={drawWordmark} />
      </group>
      <SteeringColumn position={[0.12, 1.98, 0]} length={0.26} tilt={0.62} radius={0.19} />
    </group>
  );
}

/** Black canopy on two posts, with rails and mirrors: the version in the dimension drawing. */
function Canopy({ L }: { L: Layout }) {
  const mats = useMats();
  const y = L.canopyY;
  return (
    <group>
      <mesh geometry={plate([[0.86, y - 0.11, 0.03], [0.6, y - 0.13], [-0.82, y - 0.12], [-0.93, y - 0.09, 0.03], [-0.86, y - 0.015, 0.06], [-0.6, y, 0.1], [0.55, y, 0.12], [0.82, y - 0.04, 0.06]], 1.56, { bevel: 0.04 })} material={mats.trim} />
      <mesh geometry={geo.box(1.4, 0.02, 1.3, 0.006)} material={mats.graphite} position={[-0.05, y - 0.135, 0]} />
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.085, y - 0.1 - 2.2, 0.06, 0.012)} material={mats.trim} position={[-0.795, (y - 0.1 + 2.2) / 2, s * 0.54]} />
          <mesh geometry={plate([[-0.76, y - 0.34], [-0.4, y - 0.13], [-0.5, y - 0.13], [-0.76, y - 0.26]], 0.05, { bevel: 0.006 })} material={mats.trim} position={[0, 0, s * 0.54]} />
          <mesh geometry={geo.box(0.16, 0.14, 0.1, 0.02)} material={mats.trim} position={[-0.795, 2.28, s * 0.54]} />
          <group userData={piece('electrical:work-lamps')}>
            <WorkLamp position={[-0.9, y - 0.3, s * 0.54]} yaw={Math.PI} pitch={-0.2} size={[0.08, 0.09, 0.1]} />
          </group>
          {/* hand rails beside the console and the seat */}
          <Tube points={[[0.5, 1.48, s * 0.64], [0.52, 2.0, s * 0.64], [0.46, 2.06, s * 0.64], [0.16, 2.06, s * 0.64], [0.1, 2.0, s * 0.64], [0.1, 1.48, s * 0.64]]} radius={0.016} />
          <Tube points={[[-0.16, 1.48, s * 0.64], [-0.16, 2.0, s * 0.64], [-0.22, 2.07, s * 0.64], [-0.62, 2.07, s * 0.64], [-0.7, 2.0, s * 0.64]]} radius={0.016} />
          <Tube points={[[0.5, 2.0, s * 0.64], [0.5, 2.52, s * 0.66]]} radius={0.012} />
          <Mirror position={[0.5, 2.62, s * 0.67]} height={0.25} width={0.15} yaw={s * 0.22} />
        </group>
      ))}
      <mesh geometry={geo.box(0.07, 0.07, 1.14, 0.012)} material={mats.trim} position={[-0.795, y - 0.2, 0]} />
    </group>
  );
}

/** Glazed cab with roof air conditioner, as on the leaflet cover. */
function ClosedCab({ L }: { L: Layout }) {
  const mats = useMats();
  const y = L.canopyY;
  const front: Corner[] = [[0.625, 1.72], [0.585, 2.1], [0.52, 2.5], [0.43, y - 0.2]];
  return (
    <group>
      <CabShell
        outline={[[-0.9, 1.46, 0.02], [0.6, 1.46, 0.05], [0.64, 1.72], [0.6, 2.1], [0.53, 2.5], [0.44, y - 0.18, 0.05], [-0.84, y - 0.18, 0.06]]}
        windows={[
          [[-0.3, 1.86, 0.04], [0.545, 1.86, 0.04], [0.515, 2.1], [0.45, 2.48], [0.375, y - 0.25, 0.05], [-0.3, y - 0.25, 0.04]],
          [[-0.82, 1.98, 0.04], [-0.37, 1.98, 0.04], [-0.37, y - 0.25, 0.04], [-0.775, y - 0.25, 0.04]],
          [[-0.3, 1.52, 0.03], [0.53, 1.52, 0.03], [0.555, 1.8, 0.03], [-0.3, 1.8, 0.03]],
        ]}
        halfWidth={[1.46, 0.7, y - 0.2, 0.64]}
        post={0.055}
        glazing={[front, [[-0.885, 2.28], [-0.845, y - 0.2]]]}
        frames="trim"
      />
      {/* roof and air conditioner */}
      <mesh geometry={plate([[-0.92, y - 0.2], [0.5, y - 0.2], [0.5, y - 0.14, 0.03], [0.3, y - 0.11, 0.06], [-0.8, y - 0.11, 0.06], [-0.92, y - 0.14, 0.03]], 1.4, { bevel: 0.02 })} material={mats.trim} />
      <mesh geometry={plate([[-0.8, y - 0.12], [0.24, y - 0.12], [0.1, y + 0.02, 0.08], [-0.12, y + 0.07, 0.1], [-0.72, y + 0.06, 0.06]], 1.0, { bevel: 0.04 })} material={mats.trim} />
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.42, 0.07, 0.016, 0.01)} material={mats.graphite} position={[-0.46, y - 0.02, s * 0.5]} />
          <group userData={piece('electrical:work-lamps')}>
            <WorkLamp position={[0.5, y - 0.1, s * 0.6]} size={[0.09, 0.1, 0.12]} />
            <WorkLamp position={[-0.92, y - 0.18, s * 0.6]} yaw={Math.PI} size={[0.08, 0.09, 0.11]} />
          </group>
          <Tube points={[[0.6, 1.9, s * 0.69], [0.7, 1.95, s * 0.82], [0.66, 2.5, s * 0.8], [0.5, 2.72, s * 0.67]]} radius={0.013} />
          <Mirror position={[0.71, 2.3, s * 0.86]} height={0.26} width={0.15} yaw={s * 0.22} />
          <Tube points={[[-0.34, 2.0, s * 0.71], [-0.34, 2.45, s * 0.69]]} radius={0.012} />
          <mesh geometry={geo.box(0.1, 0.03, 0.03, 0.01)} material={mats.trim} position={[-0.2, 1.83, s * 0.71]} />
        </group>
      ))}
      <Strut from={[0.628, 1.8, 0.1]} to={[0.5, 2.6, -0.1]} radius={0.009} material={mats.trim} />
      <group position={[0.475, y - 0.36, 0]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[-0.24, 0, 0]} position={[0, 0, 0.012]}>
          <CanvasDecal id="wordmark" width={0.36} height={0.096} draw={drawWordmark} />
        </group>
      </group>
    </group>
  );
}

/** Black yoke around the drum: side plates, front bumper with lamps, rear cross member. */
export function DrumYoke({ L }: { L: Layout }) {
  const mats = useMats();
  const x0 = L.drumX;
  /** Outline ahead of the drum, fitted to the front end of the model. */
  const F = (d: number) => x0 + (d * (L.front - x0)) / 1.25;
  const side: Corner[] = [
    [F(1.25), 0.72, 0.06], [F(1.25), 1.21, 0.05], [F(1.0), 1.21, 0.1], [F(0.73), 1.085, 0.14], [x0 - 0.9, 1.085, 0.1], [x0 - 1.25, 0.995, 0.06],
    [x0 - 1.25, 0.62, 0.06], [x0 - 0.94, 0.495, 0.08], [F(0.72), 0.495, 0.1],
  ];
  const slot = (x: number, y: number, w: number, h: number): Corner[] => [[x - w, y - h, h * 0.8], [x + w, y - h, h * 0.8], [x + w, y + h, h * 0.8], [x - w, y + h, h * 0.8]];
  const z = L.sideHalf - 0.0375;
  return (
    <group>
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * z]}>
          <mesh geometry={plate(side, 0.075, { bevel: 0.01, holes: [slot(F(0.83), 1.03, 0.05, 0.03), slot(F(0.86), 0.69, 0.055, 0.03)] })} material={mats.blackGloss} />
          <group position={[F(0.5), 0.86, s * 0.039]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id={`model-${L.name}`} width={0.5} height={0.12} px={1024} draw={drawModel(L.name, '#f3f3f0')} />
          </group>
          <group position={[x0 - 0.78, 0.79, s * 0.039]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="wordmark-side" width={0.6} height={0.16} px={1024} draw={drawWordmark} />
          </group>
          <mesh geometry={geo.box(0.09, 0.06, 0.004, 0)} material={mats.paint} position={[F(1.12), 0.95, s * 0.04]} />
          <Bolts at={([[0.32, 0.98], [0.42, 0.98], [0.32, 0.6], [0.42, 0.6], [-0.22, 0.98], [-0.32, 0.98], [-0.22, 0.6], [-0.32, 0.6], [-0.32, 0.79]] as const).map(([dx, y]): V3 => [x0 + dx, y, s * 0.038])} radius={0.019} material={mats.trim} />
          <Bolts at={([[1.18, 1.06], [1.08, 1.06], [1.18, 0.84], [1.08, 0.84]] as const).map(([dx, y]): V3 => [F(dx), y, s * 0.038])} radius={0.017} material={mats.trim} />
          {/* bright strip along the lower edge */}
          <mesh geometry={geo.box(1.5, 0.018, 0.004, 0)} material={mats.paint} position={[x0 - 0.12, 0.535, s * 0.039]} />
        </group>
      ))}
      {/* bumper across the front */}
      <mesh geometry={plate([[F(1.12), 0.74, 0.03], [F(1.24), 0.78, 0.03], [F(1.24), 1.12, 0.02], [F(1.0), 1.17, 0.03], [F(1.0), 1.08, 0.03], [F(1.1), 1.04, 0.03]], 2 * (z - 0.03), { bevel: 0.01 })} material={mats.blackGloss} />
      <mesh geometry={geo.box(0.006, 0.03, 2 * (z - 0.06), 0)} material={mats.paint} position={[F(1.24) + 0.001, 1.1, 0]} />
      <group position={[F(1.24) + 0.004, 0.94, 0]} rotation={[0, Math.PI / 2, 0]}>
        <CanvasDecal id="wordmark-side" width={0.56} height={0.149} px={1024} draw={drawWordmark} />
      </group>
      {zs.map((s) => (
        <group key={`fr${s}`}>
          <mesh geometry={geo.box(0.004, 0.27, 0.34, 0)} material={mats.chevron} position={[F(1.24) + 0.002, 0.935, s * 0.88]} />
          <mesh geometry={geo.box(0.008, 0.06, 0.09, 0.004)} material={mats.paint} position={[F(1.24) + 0.005, 0.95, s * 0.8]} />
          {/* lamp housing: two head lamps and the indicator */}
          <group userData={piece('electrical:head-lamps')}>
            <mesh geometry={plate([[F(0.86), 1.14], [F(1.2), 1.14], [F(1.2), 1.33, 0.03], [F(0.94), 1.35, 0.03]], 0.56, { bevel: 0.014 })} material={mats.blackGloss} position={[0, 0, s * 0.77]} />
            {[0.64, 0.82].map((q) => (
              <group key={q} position={[F(1.2) + 0.002, 1.235, s * q]}>
                <mesh geometry={geo.box(0.012, 0.135, 0.16, 0.008)} material={mats.steel} />
                <mesh geometry={geo.box(0.014, 0.115, 0.14, 0.008)} material={mats.lamp} position={[0.003, 0, 0]} />
              </group>
            ))}
            <mesh geometry={geo.box(0.014, 0.135, 0.07, 0.008)} material={mats.reflector} position={[F(1.2) + 0.002, 1.235, s * 0.96]} />
          </group>
          <Tube points={[[F(0.93), 1.35, s * 0.6], [F(0.93), 1.39, s * 0.6], [F(1.1), 1.39, s * 0.6], [F(1.1), 1.34, s * 0.6]]} radius={0.009} />
        </group>
      ))}
      {/* rear cross member and the neck to the joint */}
      <mesh geometry={plate([[x0 - 1.24, 0.56, 0.04], [x0 - 1.02, 0.56, 0.04], [x0 - 1.0, 1.0, 0.04], [x0 - 1.22, 1.0, 0.04]], 2 * (z - 0.03), { bevel: 0.012 })} material={mats.blackGloss} />
      {[0.64, 0.92].map((y) => (
        <mesh key={y} geometry={plate([[x0 - 1.2, -0.34], [0.04, -0.16, 0.04], ...arcPoints(0, 0, 0.16, 260, 100, 10), [0.04, 0.16, 0.04], [x0 - 1.2, 0.34]], 0.06, { bevel: 0.01 })} material={mats.graphite} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      {/* scrapers in front of and behind the drum */}
      {zs.map((q) => (
        <mesh key={`sc${q}`} geometry={geo.box(0.016, 0.08, L.drumHalf * 2 - 0.08, 0.004)} material={mats.graphite} position={[x0 + q * 0.79, 0.67, 0]} rotation={[0, 0, q * 0.3]} />
      ))}
      {/* mounts with the rubber pads: eight per side, sixteen in all */}
      {zs.map((s) => (
        <group key={`mt${s}`} position={[x0, 0, 0]}>
          <mesh geometry={plate([[-0.34, 0.5, 0.06], [0.34, 0.5, 0.06], [0.42, 0.78, 0.1], [0.34, 1.07, 0.06], [-0.34, 1.07, 0.06], [-0.42, 0.78, 0.1]], 0.035, { bevel: 0.008 })} material={mats.paint} position={[0, 0, s * 1.02]} />
          {([[0.25, 0.33], [-0.25, 0.33], [0.25, -0.33], [-0.25, -0.33], [0.4, 0.14], [-0.4, 0.14], [0.4, -0.14], [-0.4, -0.14]] as const).map(([dx, dy]) => (
            <group key={`${dx}${dy}`} position={[dx, L.drumR + dy, s * 0.95]}>
              <mesh geometry={lathe([[0, -0.07], [0.085, -0.07], [0.09, -0.05], [0.062, -0.02], [0.062, 0.02], [0.09, 0.05], [0.085, 0.07], [0, 0.07]], 24)} material={mats.rubber} />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Rolling drum: steel shell, white dished ends, and pads on the pad foot version. */
export function Drum({ L, pads }: { L: Layout; pads: { count: number; areaCm2: number } | null }) {
  const mats = useMats();
  const R = L.drumR;
  const W = L.drumHalf;
  const rows = 8;
  const perRow = pads ? pads.count / rows : 0;
  const face = pads ? Math.sqrt(pads.areaCm2) / 100 : 0;
  // One pad: a tapered block whose upper face has the published area.
  const pad = pads && plate([[-0.075, 0], [0.075, 0], [face / 2, L.pad, 0.012], [-face / 2, L.pad, 0.012]], face * 1.04, { bevel: 0.01, taper: [0, 1.22, L.pad, 1] });
  return (
    <group>
      <mesh geometry={lathe([[R - 0.004, -W], [R, -W + 0.006], [R, W - 0.006], [R - 0.004, W]], 128)} material={mats.drum} />
      {/* inside of the shell and its bulkhead, seen through the cut in Chapter 3 */}
      <mesh geometry={lathe([[R - 0.035, W * 0.78], [R - 0.035, -0.5], [R - 0.06, -0.52], [0.16, -0.52]], 96)} material={mats.graphite} />
      {zs.map((s) => (
        <group key={s} rotation={[s > 0 ? 0 : Math.PI, 0, 0]}>
          <mesh geometry={lathe([[R - 0.004, W], [R - 0.028, W + 0.001], [R - 0.03, W - 0.2], [R - 0.07, W - 0.235], [0.24, W - 0.235], [0.22, W - 0.215], [0.05, W - 0.21]], 96)} material={mats.rim} />
          {/* fill plugs and weld studs: they make the rotation visible */}
          {([[0.52, 1.2], [0.57, 4.25]] as const).map(([r, a]) => (
            <group key={a} position={[Math.cos(a) * r, Math.sin(a) * r, W - 0.225]}>
              <mesh geometry={geo.cylZ(0.045, 0.03, 24)} material={mats.rim} />
              <mesh geometry={geo.cylZ(0.026, 0.05, 6)} material={mats.graphite} />
            </group>
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <mesh key={i} geometry={geo.cylZ(0.016, 0.03, 6)} material={mats.steel} position={[Math.cos(a) * 0.3, Math.sin(a) * 0.3, W - 0.225]} />;
          })}
        </group>
      ))}
      {pad &&
        Array.from({ length: rows }, (_, j) =>
          Array.from({ length: perRow }, (_, i) => {
            const a = ((i + (j % 2) / 2) / perRow) * Math.PI * 2;
            return (
              <group key={`${j}${i}`} rotation={[0, 0, a]}>
                <mesh geometry={pad} material={mats.drum} position={[R - 0.004, 0, W * (-0.875 + (1.75 * j) / (rows - 1))]} rotation={[0, 0, -Math.PI / 2]} />
              </group>
            );
          }),
        )}
    </group>
  );
}

/** Travel motor on the hub of driven drums (right side). */
export function DrumMotor({ L }: { L: Layout }) {
  const mats = useMats();
  return (
    <group position={[L.drumX, L.drumR, -L.drumHalf + 0.06]}>
      <mesh geometry={geo.cylZ(0.2, 0.16, 32)} material={mats.graphite} />
      <mesh geometry={geo.cylZ(0.12, 0.1, 28)} material={mats.graphite} position={[0, 0, -0.1]} />
      <JointPin width={0.26} radius={0.04} boss="graphite" />
    </group>
  );
}
