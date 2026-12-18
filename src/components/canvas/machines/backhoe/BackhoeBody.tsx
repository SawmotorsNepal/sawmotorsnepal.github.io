import type { BackhoeSpec } from '../../../../data/machines';
import { arcPoints, geo, plate, sheet, type Corner } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { CanvasDecal, drawPanel, drawPlainLogo, drawWarning } from '../../parts/CanvasDecals';
import { Beacon, CabShell, Dashboard, Levers, Mirror, OperatorSeat, SteeringColumn, TelematicsMast, Tube, WorkLamp } from '../../parts/Cabin';
import { along, Bolts, GrabLoop, JointPin } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import { AIR_CLEANER, STACK, STACK_HEIGHT, type Layout } from './layout';
import { piece } from '../../explorer/piece';

/**
 * Everything on the backhoe that does not move: hood, loader towers, cab, rear fenders and
 * the rear frame. Outlines are measured on the side view of the 08/25 leaflet (wheelbase
 * 2.18 m), details on its cover photo. Machine axes: x forward from the middle of the
 * wheelbase, y up, z to the left.
 */

const zs = [1, -1] as const;
const REAR_GLASS: Corner[] = [[-1.93, 1.5], [-1.885, 2.76]];
type Vec = [number, number, number];

export function BackhoeBody({ spec, L, options }: { spec: BackhoeSpec; L: Layout; options: { acCabin: boolean; telematics: boolean; beacon: boolean; sunVisor: boolean } }) {
  return (
    <>
      <Chassis L={L} />
      <Hood L={L} />
      <group userData={piece('cabin:cab')}>
        <Cab L={L} {...options} />
      </group>
      <RearFenders spec={spec} L={L} />
      <group userData={piece('stabilizers:frame')}>
        <RearFrame L={L} />
      </group>
    </>
  );
}

function Chassis({ L }: { L: Layout }) {
  const mats = useMats();
  return (
    <group>
      {/* main frame and cross members */}
      {zs.map((s) => (
        <mesh key={s} geometry={plate([[L.slewX + 0.24, 0.56], [1.36, 0.56], [1.36, 0.86], [0.3, 0.92], [L.slewX + 0.24, 0.92]], 0.1, { bevel: 0.01 })} material={mats.graphite} position={[0, 0, s * 0.35]} />
      ))}
      <mesh geometry={geo.box(2.9, 0.22, 0.62, 0.03)} material={mats.graphite} position={[-0.42, 0.7, 0]} />
      {/* nose: painted skirt under the grille, with the tow eye */}
      <mesh geometry={plate([[0.82, 0.62, 0.04], [1.24, 0.66, 0.06], [1.3, 1.04, 0.04], [0.82, 1.04]], 0.66, { bevel: 0.025 })} material={mats.paint} />
      <mesh geometry={geo.torus(0.05, 0.016)} material={mats.graphite} position={[1.29, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]} />
      {/* tool box (left) and tank (right), step, filler cap */}
      {zs.map((s) => (
        <group key={`bx${s}`}>
          <mesh geometry={plate([[-0.42, 0.46, 0.05], [0.54, 0.46, 0.05], [0.58, 0.56, 0.04], [0.58, 1.04, 0.03], [-0.42, 1.04, 0.03]], 0.4, { bevel: 0.018 })} material={mats.graphite} position={[0, 0, s * 0.65]} />
          <mesh geometry={geo.box(0.36, 0.05, 0.1, 0.012)} material={mats.trim} position={[-0.3, 0.8, s * 0.88]} />
          <mesh geometry={geo.box(0.62, 0.035, 0.16, 0.01)} material={mats.checker} position={[0.02, 0.4, s * 0.78]} />
          {[-0.22, 0.26].map((x) => (
            <mesh key={x} geometry={geo.box(0.03, 0.14, 0.03, 0.006)} material={mats.trim} position={[x, 0.46, s * 0.72]} />
          ))}
          <Bolts at={[[-0.37, 0.98, s * 0.852], [0.52, 0.98, s * 0.852], [-0.37, 0.53, s * 0.852], [0.48, 0.53, s * 0.852]]} radius={0.013} />
        </group>
      ))}
      <group position={[0.38, 0.86, 0.853]}>
        <CanvasDecal id="warning" width={0.085} height={0.13} px={256} draw={drawWarning} />
      </group>
      <mesh geometry={geo.box(0.1, 0.075, 0.004, 0)} material={mats.paint} position={[0.16, 0.95, 0.852]} />
      <mesh geometry={geo.cylY0(0.055, 0.06, 24)} material={mats.trim} position={[0.1, 1.03, 0.66]} />
      <mesh geometry={geo.cylY0(0.055, 0.06, 24)} material={mats.trim} position={[0.1, 1.03, -0.66]} />
    </group>
  );
}

/** Painted hood that falls towards the nose, black grille with the logo, mesh side openings. */
function Hood({ L }: { L: Layout }) {
  const mats = useMats();
  const front: Corner[] = [[1.262, 1.02], [1.272, 1.2], [1.262, 1.36], [1.232, 1.5], [1.185, 1.585]];
  return (
    <group>
      <mesh
        geometry={plate([[-0.02, 1.02], [1.2, 1.02, 0.03], [1.25, 1.1, 0.05], [1.235, 1.46, 0.08], [1.14, 1.62, 0.12], [0.9, 1.69, 0.2], [0.12, 1.845, 0.08], [-0.02, 1.855, 0.02]], 0.9, {
          bevel: 0.035,
          taper: [1.02, 1, 1.86, 0.93],
        })}
        material={mats.paint}
      />
      {/* grille: black frame, dense slats, white logo */}
      <mesh geometry={sheet(front, -0.014, 0.66)} material={mats.trim} />
      {Array.from({ length: 15 }, (_, i) => {
        const y = 1.045 + i * 0.033;
        const x = y < 1.36 ? 1.272 : 1.268 - (y - 1.36) * 0.26;
        return <mesh key={i} geometry={geo.box(0.012, 0.01, 0.6, 0.003)} material={mats.graphite} position={[x + 0.012, y, 0]} />;
      })}
      <group position={[1.289, 1.36, 0]} rotation={[0, Math.PI / 2, 0]}>
        <CanvasDecal id="logo-white" width={0.34} height={0.085} px={512} draw={drawPlainLogo('#f0eee6')} />
      </group>
      {/* side openings behind the arms */}
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.442]}>
          <mesh geometry={plate([[0.66, 1.1, 0.03], [1.1, 1.1, 0.03], [1.12, 1.36, 0.04], [0.7, 1.47, 0.05]], 0.02, { bevel: 0.004 })} material={mats.trim} />
          <mesh geometry={plate([[0.28, 1.1, 0.03], [0.58, 1.1, 0.03], [0.61, 1.49, 0.05], [0.28, 1.57, 0.05]], 0.02, { bevel: 0.004 })} material={mats.trim} />
          {[1.16, 1.22, 1.28, 1.34].map((y) => (
            <mesh key={y} geometry={geo.box(0.78, 0.012, 0.028, 0.004)} material={mats.graphite} position={[0.68, y, 0]} />
          ))}
        </group>
      ))}
      {/* hydraulic lines along the edge of the hood, as on the photo */}
      {zs.map((s) => (
        <group key={`ln${s}`}>
          <Strut from={[1.02, 1.672, s * 0.425]} to={[0.1, 1.858, s * 0.425]} radius={0.014} material={mats.trim} />
          <Strut from={[1.02, 1.64, s * 0.442]} to={[0.1, 1.826, s * 0.442]} radius={0.014} material={mats.trim} />
        </group>
      ))}
      <GrabLoop position={[0.62, 1.74, 0]} width={0.12} height={0.1} radius={0.01} />
      {/* air pre-cleaner */}
      <group position={AIR_CLEANER as Vec} userData={piece('cooling:air-cleaner')}>
        <mesh geometry={geo.cylY0(0.062, 0.12, 24)} material={mats.trim} />
        <mesh geometry={geo.cyl(0.15, 0.12, 0.045, 36)} material={mats.trim} position={[0, 0.125, 0]} />
        <mesh geometry={geo.cyl(0.15, 0.15, 0.075, 36)} material={mats.steel} position={[0, 0.182, 0]} />
        <mesh geometry={geo.cyl(0.1, 0.16, 0.04, 36)} material={mats.graphite} position={[0, 0.24, 0]} />
        <mesh geometry={geo.cylY0(0.018, 0.035, 12)} material={mats.trim} position={[0, 0.255, 0]} />
      </group>
      {/* exhaust stack with an outward bend */}
      <group position={STACK as Vec} userData={piece('cooling:exhaust')}>
        <mesh geometry={geo.cylY0(0.052, STACK_HEIGHT, 24)} material={mats.blackGloss} />
        <mesh geometry={geo.torus(0.09, 0.052, Math.PI * 0.5)} material={mats.blackGloss} position={[0, STACK_HEIGHT, -0.09]} rotation={[0, -Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.052, 0.06, 24)} material={mats.blackGloss} position={[0, STACK_HEIGHT + 0.09, -0.12]} />
        <mesh geometry={geo.cylZ(0.043, 0.004, 24)} material={mats.trim} position={[0, STACK_HEIGHT + 0.09, -0.152]} />
      </group>
      {/* loader towers with the three pins of the linkage */}
      {zs.map((s) => (
        <group key={`tw${s}`} position={[0, 0, s * 0.515]} userData={piece('loader:towers')}>
          <mesh geometry={plate([[-0.06, 0.82], [0.46, 0.82, 0.04], [0.34, 1.16, 0.08], [0.31, 1.62, 0.1], [0.24, 1.88, 0.08], [0.02, 1.92, 0.08], [-0.06, 1.7, 0.06]], 0.07, { bevel: 0.012 })} material={mats.paint} />
          {L.towerPins.map(([x, y], i) => (
            <JointPin key={i} position={[x, y, s * 0.1]} width={0.24} radius={i === 0 ? 0.05 : 0.038} />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Wide-view ROPS / FOPS cab: full width over the fenders, sides leaning in, painted roof. */
function Cab({ L, acCabin, telematics, beacon, sunVisor }: { L: Layout; acCabin: boolean; telematics: boolean; beacon: boolean; sunVisor: boolean }) {
  const mats = useMats();
  const arch = (r: number, from: number, to: number, n = 12) => arcPoints(L.rearX, L.Rr, r, from, to, n);
  const lean = [1.3, 0.87, 2.76, 0.79] as const;
  const windscreen: Corner[] = [[-0.062, 1.9], [-0.12, 2.12], [-0.2, 2.36], [-0.29, 2.6], [-0.35, 2.76]];
  return (
    <group>
      <CabShell
        outline={[
          [-0.065, 1.27, 0.02],
          [-0.055, 1.88],
          [-0.35, 2.765],
          [-1.9, 2.765],
          [-1.985, 1.42, 0.02],
          [-1.82, 1.39],
          ...arch(0.985, 136, 43),
          [-0.34, 1.27, 0.03],
        ].map((p) => p as Corner)}
        windows={[
          // door: upper pane, lower pane that follows the fender
          [[-1.085, 1.9, 0.05], [-0.78, 1.83, 0.1], [-0.2, 1.83, 0.05], [-0.19, 1.95, 0.05], [-0.42, 2.69, 0.05], [-1.085, 2.69, 0.04]],
          [[-0.15, 1.36, 0.03], [-0.15, 1.73, 0.04], [-0.62, 1.745, 0.1], [-0.98, 1.81, 0.02], ...arch(1.055, 85, 45, 6), [-0.3, 1.36, 0.03]],
          // behind the door pillar and the rear corner
          [[-1.6, 1.79, 0.04], [-1.18, 1.84, 0.04], [-1.18, 2.69, 0.04], [-1.6, 2.69, 0.04]],
          [[-1.92, 1.5, 0.03], [-1.69, 1.62, 0.03], [-1.69, 2.69, 0.03], [-1.845, 2.69, 0.03]],
        ]}
        halfWidth={lean}
        post={0.06}
        glazing={[windscreen, REAR_GLASS]}
      />
      {/* front panes beside the hood, sill, firewall, floor */}
      {zs.map((s) => (
        <group key={`fp${s}`}>
          <mesh geometry={geo.box(0.012, 0.52, 0.3, 0)} material={mats.glass} position={[-0.07, 1.6, s * 0.66]} renderOrder={1} />
          <mesh geometry={geo.box(0.03, 0.05, 0.34, 0.008)} material={mats.steel} position={[-0.058, 1.885, s * 0.66]} />
        </group>
      ))}
      <mesh geometry={geo.box(0.05, 0.62, 1.02, 0.01)} material={mats.graphite} position={[-0.075, 1.58, 0]} />
      <mesh geometry={geo.box(1.7, 0.07, 1.64, 0.02)} material={mats.trim} position={[-0.92, 1.27, 0]} />
      {zs.map((s) => (
        <mesh key={`wl${s}`} geometry={sheet(arch(0.985, 140, 40, 14), 0.02, 0.34)} material={mats.trim} position={[0, 0, s * 0.69]} />
      ))}
      {/* roof with a raised crown and drip edge */}
      <mesh geometry={plate([[-2.06, 2.755], [-0.13, 2.755], [-0.11, 2.8, 0.03], [-0.34, 2.875, 0.1], [-1.1, 2.9, 0.3], [-1.9, 2.885, 0.1], [-2.08, 2.815, 0.03]], 1.72, { bevel: 0.03, taper: [2.755, 1, 2.9, 0.93] })} material={mats.paint} />
      <mesh geometry={geo.box(1.7, 0.03, 1.5, 0.01)} material={mats.trim} position={[-1.12, 2.745, 0]} />
      {acCabin && (
        <group position={[-1.16, 2.88, 0]}>
          <mesh geometry={plate([[-0.62, 0], [0.64, 0], [0.5, 0.15, 0.08], [0.2, 0.2, 0.12], [-0.5, 0.18, 0.08]], 1.16, { bevel: 0.04, taper: [0, 1, 0.2, 0.86] })} material={mats.paint} />
          {zs.map((s) => (
            <mesh key={s} geometry={geo.box(0.26, 0.055, 0.02, 0.02)} material={mats.trim} position={[-0.28, 0.1, s * 0.55]} />
          ))}
        </group>
      )}
      {beacon && <Beacon position={acCabin ? [-1.86, 2.88, -0.5] : [-0.95, 2.9, -0.5]} on />}
      {telematics && <TelematicsMast position={[-1.86, 2.88, 0.5]} />}

      {/* work lamps under the roof, front and rear */}
      {zs.map((s) => (
        <group key={`lp${s}`} userData={piece('electrical:work-lamps')}>
          <WorkLamp position={[-0.12, 2.84, s * 0.7]} yaw={s * -0.25} pitch={-0.12} />
          <WorkLamp position={[-2.04, 2.72, s * 0.68]} yaw={Math.PI + s * 0.2} pitch={-0.2} size={[0.1, 0.1, 0.13]} />
        </group>
      ))}
      {/* head lamp with indicator and mirror on tube arms at the front pillars */}
      {zs.map((s) => (
        <group key={`hl${s}`}>
          <Tube points={[[-0.13, 2.08, s * 0.82], [0.02, 2.08, s * 0.95]]} />
          <group position={[0.07, 2.1, s * 1.0]} userData={piece('electrical:head-lamps')}>
            <mesh geometry={plate([[-0.07, -0.13, 0.04], [0.06, -0.14, 0.02], [0.06, 0.14, 0.02], [-0.07, 0.12, 0.04]], 0.17, { bevel: 0.018 })} material={mats.trim} />
            <mesh geometry={geo.box(0.008, 0.15, 0.135, 0.003)} material={mats.lamp} position={[0.062, 0.045, 0]} />
            <mesh geometry={geo.box(0.008, 0.07, 0.135, 0.003)} material={mats.reflector} position={[0.062, -0.085, 0]} />
          </group>
          <Tube points={[[-0.3, 2.68, s * 0.8], [-0.06, 2.7, s * 0.98], [0.0, 2.64, s * 1.02], [0.0, 2.5, s * 1.02]]} radius={0.012} />
          <Mirror position={[0.02, 2.46, s * 1.02]} height={0.28} width={0.17} yaw={s * 0.25} />
          {/* door: handle, hinges, grab rail */}
          <mesh geometry={geo.box(0.13, 0.028, 0.028, 0.01)} material={mats.trim} position={[-0.32, 1.785, s * 0.875]} />
          <mesh geometry={geo.cylZ(0.022, 0.03, 16)} material={mats.steel} position={[-0.25, 1.785, s * 0.866]} />
          {[2.0, 2.5].map((y) => (
            <mesh key={y} geometry={geo.box(0.07, 0.1, 0.03, 0.01)} material={mats.trim} position={[-1.13, y, s * (0.872 - (y - 1.3) * 0.055)]} />
          ))}
          <Tube points={[[-1.42, 1.95, s * 0.8], [-1.42, 2.5, s * 0.77]]} radius={0.013} />
        </group>
      ))}
      {/* wiper */}
      <Strut from={[-0.1, 1.97, 0.1]} to={[-0.255, 2.48, -0.26]} radius={0.01} material={mats.trim} />
      {sunVisor && (
        <group position={[-0.4, 2.7, 0]}>
          <mesh geometry={geo.cylZ(0.028, 1.4, 14)} material={mats.steel} />
          <mesh geometry={geo.box(0.012, 0.28, 1.34, 0.004)} material={mats.trim} position={[0.045, -0.13, 0]} rotation={[0, 0, 0.32]} />
          <mesh geometry={geo.cylZ(0.013, 1.36, 10)} material={mats.steel} position={[0.09, -0.265, 0]} />
        </group>
      )}

      {/* operator station: seat, front console, loader and backhoe levers */}
      <OperatorSeat position={[-0.98, 1.3, 0]} height={0.5} />
      <Dashboard position={[-0.22, 1.86, 0]} width={0.56} />
      <mesh geometry={geo.box(0.16, 0.42, 0.34, 0.04)} material={mats.graphite} position={[-0.2, 1.5, 0]} />
      <group userData={piece('steering:wheel')}>
        <SteeringColumn position={[-0.28, 1.62, 0]} length={0.42} tilt={0.55} />
      </group>
      <Levers at={[[-0.78, 1.68, 0.36], [-0.7, 1.68, 0.36], [-0.78, 1.68, -0.36]]} />
      <Levers at={[[-1.5, 1.72, 0.14], [-1.5, 1.72, -0.14]]} height={0.3} lean={-0.2} />
      <mesh geometry={geo.box(0.3, 0.36, 0.5, 0.04)} material={mats.graphite} position={[-1.5, 1.52, 0]} />
    </group>
  );
}

/** Crescent fenders over the rear tyres, rolled over at the outer edge. */
function RearFenders({ spec, L }: { spec: BackhoeSpec; L: Layout }) {
  const mats = useMats();
  const at = (r: number, from: number, to: number, n = 22) => arcPoints(L.rearX, L.Rr, r, from, to, n);
  const z = L.fenderZ;
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={sheet(at(0.985, 158, 36, 24), -0.03, 0.46)} material={mats.paint} position={[0, 0, s * (z - 0.23)]} />
          <mesh geometry={plate([...at(0.985, 34, 160, 26), ...at(0.83, 156, 40, 22)], 0.05, { bevel: 0.02 })} material={mats.paint} position={[0, 0, s * z]} />
          <mesh geometry={sheet(at(0.955, 156, 38, 18), 0.012, 0.42)} material={mats.trim} position={[0, 0, s * (z - 0.23)]} />
          {/* axle hub with the planetary reduction */}
          <mesh userData={piece('axles:rear-hubs')} geometry={geo.cylZ(0.2, 0.16, 28)} material={mats.graphite} position={[L.rearX, L.Rr, s * (spec.dimensions.trackRearM / 2 - L.rearTyre.widthM / 2 - 0.07)]} />
          {/* tail lamps */}
          <group position={[L.rearX - 0.94, 1.12, s * 0.86]} userData={piece('electrical:tail-lamps')}>
            <mesh geometry={geo.box(0.05, 0.1, 0.16, 0.012)} material={mats.trim} />
            <mesh geometry={geo.box(0.02, 0.075, 0.08, 0.006)} material={mats.tailLight} position={[-0.026, 0, s * 0.035]} />
            <mesh geometry={geo.box(0.02, 0.075, 0.05, 0.006)} material={mats.reflector} position={[-0.026, 0, s * -0.045]} />
          </group>
        </group>
      ))}
      <group userData={piece('axles:rear')}>
        <mesh geometry={geo.box(0.28, 0.26, spec.dimensions.trackRearM + 0.02, 0.05)} material={mats.graphite} position={[L.rearX, L.Rr, 0]} />
        <mesh geometry={geo.sphere(0.22, 24)} material={mats.graphite} position={[L.rearX, L.Rr, 0]} />
      </group>
      <group position={[L.rearX + 0.02, 1.585, z + 0.027]}>
        <CanvasDecal id="panel-4x4" width={0.3} height={0.105} px={256} draw={drawPanel('4x4')} />
      </group>
    </group>
  );
}

/** Rear frame: two machined rails carry the king post, vertical stabilizer posts close the ends. */
function RearFrame({ L }: { L: Layout }) {
  const mats = useMats();
  const x = L.frameX;
  return (
    <group>
      <mesh geometry={plate([[x - 0.06, 0.62, 0.02], [x + 0.22, 0.7, 0.04], [x + 0.28, 1.1, 0.06], [x + 0.12, 1.42, 0.04], [x - 0.06, 1.46, 0.02]], 0.1, { bevel: 0.014 })} material={mats.paint} position={[0, 0, 0.62]} />
      <mesh geometry={plate([[x - 0.06, 0.62, 0.02], [x + 0.22, 0.7, 0.04], [x + 0.28, 1.1, 0.06], [x + 0.12, 1.42, 0.04], [x - 0.06, 1.46, 0.02]], 0.1, { bevel: 0.014 })} material={mats.paint} position={[0, 0, -0.62]} />
      <mesh geometry={geo.box(0.06, 0.66, 1.72, 0.015)} material={mats.graphite} position={[x + 0.02, 1.04, 0]} />
      {[0.74, 1.36].map((y) => (
        <group key={y}>
          <mesh geometry={geo.box(0.13, 0.13, 1.78, 0.02)} material={mats.paint} position={[x, y, 0]} />
          <mesh geometry={geo.box(0.05, 0.1, 1.74, 0.012)} material={mats.steel} position={[x - 0.085, y, 0]} />
        </group>
      ))}
      {zs.map((s) => (
        <group key={s} position={[L.stabX, 0, s * L.stabZ]}>
          {/* outer post with collar and cap blocks */}
          <mesh geometry={plate([[-0.1, -0.11, 0.03], [0.1, -0.11, 0.03], [0.1, 0.11, 0.03], [-0.1, 0.11, 0.03]], 1.2, { bevel: 0.012 })} material={mats.paint} position={[0, 1.03, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={plate([[-0.115, -0.125, 0.03], [0.115, -0.125, 0.03], [0.115, 0.125, 0.03], [-0.115, 0.125, 0.03]], 0.12, { bevel: 0.012 })} material={mats.paint} position={[0, 0.45, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <JointPin position={[0.045, 0.45, 0]} width={0.27} radius={0.024} />
          <mesh geometry={geo.box(0.17, 0.05, 0.2, 0.012)} material={mats.trim} position={[0, 1.66, 0]} />
          {zs.map((q) => (
            <mesh key={q} geometry={geo.box(0.16, 0.13, 0.075, 0.018)} material={mats.trim} position={[0, 1.73, q * 0.06]} />
          ))}
          <Bolts at={along([-0.05, 1.56, s * 0.111], [0.05, 1.56, s * 0.111], 2)} radius={0.012} />
          {/* pressure sleeve of the cylinder inside the post (Chapter 2) */}
          <mesh geometry={geo.sleeve(0.075, 1.12)} material={mats.hydraulic.support.sleeve} position={[0, 0.48, 0]} renderOrder={3} />
          <Tube points={[[0.13, 1.5, 0], [0.16, 1.4, -s * 0.02], [0.16, 0.95, -s * 0.02], [0.22, 0.88, -s * 0.14]]} radius={0.011} />
        </group>
      ))}
    </group>
  );
}
