import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3, type Group } from 'three';
import { chargeAt, CRANK, cycleDeg, pistonAt, strokeOf, throwOf, type CylinderCount } from '../../../lib/engineCycle';
import { engineMarkers } from '../../../lib/engineMarkers';
import { frameDelta } from '../../../lib/stage';
import { engineDrive, globalUniforms, setGlow, type EngineGlow } from '../../../shaders/uniforms';
import { transient, useExperienceStore } from '../../../store/useExperienceStore';
import { QUIET_PIVOT } from '../batch/bakeRig';
import { gearGeometry, geo, hoseGeometry, type V3 } from '../parts/geometry';
import { useMats } from '../parts/MachineMaterials';
import { Strut } from '../parts/Strut';
import { piece } from '../explorer/piece';
import { BLOCK, coolantLoop, CORE, CYLINDERS, FRONT, gasAndPower, RADIATOR_X, SHAFT_Y, TURBO, type EngineBayProps } from './enginePipes';

/**
 * Running diesel with two to four cylinders and everything that moves through it: fresh
 * air, burnt gas, coolant, and the power that leaves the crankshaft. The leaflets confirm
 * the cylinders, the cooling, the turbocharger, the clutch or torque converter and the gear
 * counts; the arrangement is illustrative and shared by all machines.
 *
 * Coordinates are engine space (see enginePipes.ts). Everything here uses the engine-bay
 * materials, which are only drawn while the hood is open, so it costs nothing in the
 * other chapters.
 */

type Vec = [number, number, number];
const ALONG_X: Vec = [0, Math.PI / 2, 0];
const FORWARD = new Vector3(1, 0, 0);
const CHARGES: readonly EngineGlow[] = ['charge1', 'charge2', 'charge3', 'charge4'];
const HEAD_Y = 0.612;
/** Piston pin → crown. */
const CROWN = 0.0425;
/** Pistons that move together: in a four they pair up half a turn apart, in the others each is alone. */
const PAIRS: Record<CylinderCount, readonly (readonly number[])[]> = { 4: [[0, 3], [1, 2]], 3: [[0], [1], [2]], 2: [[0], [1]] };
/** Main bearings of the crankshaft, between the cylinders. */
const BEARINGS: Record<CylinderCount, readonly number[]> = { 4: [-0.6, -0.39, -0.17, 0.05, 0.29], 3: [-0.58, -0.31, -0.03, 0.27], 2: [-0.58, -0.31, -0.01] };
const ring = (n: number, r: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);

/** Built once the machine is on screen: nobody sees it before Chapter 2. */
export function EngineBay(props: EngineBayProps) {
  return useExperienceStore((s) => s.engineBuilt) ? <Engine {...props} /> : null;
}

function Engine(props: EngineBayProps) {
  const { position, scale, facing, ats, cylinders = 4, turbo: charged = true } = props;
  const bores = CYLINDERS[cylinders];
  const pairs = PAIRS[cylinders];
  const [middle, length] = BLOCK[cylinders];
  const front = FRONT[cylinders];
  const mats = useMats();
  const fan = useRef<Group>(null);
  const crank = useRef<Group>(null);
  const layshaft = useRef<Group>(null);
  const output = useRef<Group>(null);
  const turbo = useRef<Group>(null);
  const pistons = useRef<(Group | null)[]>([]);
  const rods = useRef<(Group | null)[]>([]);
  const charges = useRef<(Group | null)[]>([]);

  // Rigs pass the placement inline; key the memo on its content.
  const key = JSON.stringify(props);
  const built = useMemo(() => {
    const p = JSON.parse(key) as EngineBayProps;
    const { pipes, can, canMid, outlet } = gasAndPower(p);
    // The group below turns the engine by 180° for the cranes, which would also send the
    // pipes to the far side. Pre-flipping Z keeps +Z towards the camera on every machine.
    const flip = (points: readonly V3[]): V3[] => points.map(([x, y, z]): V3 => [x, y, z * p.facing]);
    const count = p.cylinders ?? 4;
    const all = [...coolantLoop(count), ...pipes];

    const [px, py, pz] = p.position;
    const world = ([x, y, z]: V3): Vec => [px + p.facing * x * p.scale, py + y * p.scale, pz + z * p.scale];
    const f = FRONT[count];
    const stations = {
      power: ([[CYLINDERS[count][count - 2], 0.56, 0.08], [BLOCK[count][0], 0.2, 0.06], [-0.76, 0.34, 0.16], [-1.0, 0.36, 0.16]] as V3[]).map(world),
      coolant: ([[0.38 + f, SHAFT_Y, 0.1], [-0.28, 0.6, 0.2], [0.36 + f, 0.84, 0], [RADIATOR_X + f, 0.66, 0.36]] as V3[]).map(world),
      exhaust: ([[f ? BLOCK[count][0] + 0.08 : -0.02, 0.69, 0.31], ...((p.turbo ?? true) ? [[TURBO.turbine, TURBO.y - 0.05, 0.36]] : []), [canMid[0], canMid[1] + (p.stack.silencer || p.stack.under ? 0 : 0.07), canMid[2]], outlet] as V3[]).map(world),
    };
    transient.telemetry.strokes.length = count;
    const [from, to] = flip(can);
    return {
      flows: all.map((q) => ({ line: q.line, geometry: hoseGeometry(flip(q.points), q.radius, q.segments ?? 48, 16) })),
      skins: all.flatMap((q) => (q.glass ? [{ part: q.glass.part, geometry: hoseGeometry(flip(q.points), q.glass.radius, 40, 18) }] : [])),
      can: { from, to },
      stations,
    };
  }, [key]);
  useEffect(() => () => [...built.flows, ...built.skins].forEach((q) => q.geometry.dispose()), [built]);

  useEffect(() => {
    engineMarkers.world = built.stations;
    return () => {
      engineMarkers.world = null;
    };
  }, [built]);

  const motion = useRef({ crank: 0, turbo: 0, gas: { rgb: [0, 0, 0] as Vec, fill: 0 } });
  useFrame((_, dtRaw) => {
    if (globalUniforms.uCut.value < 0.002) return;
    const dt = frameDelta(dtRaw);
    const { speed, power, coolant, exhaust } = engineDrive;
    const m = motion.current;
    // Slow motion: at rated speed one turn takes about 0.9 s instead of 27 ms.
    m.crank += dt * (1.2 + 5.8 * speed);
    m.turbo += dt * (4 + 16 * speed);
    const a = m.crank;

    if (crank.current) crank.current.rotation.x = a;
    // Gear pairs 20:26 and 18:28, so meshing teeth really run at the same speed.
    if (layshaft.current) layshaft.current.rotation.x = -a * (20 / 26) + 0.12;
    if (output.current) output.current.rotation.x = a * (20 / 26) * (18 / 28);
    if (fan.current) fan.current.rotation.x = a * 1.3;
    if (turbo.current) turbo.current.rotation.x = m.turbo;

    pairs.forEach((pair, i) => {
      const { y, tilt } = pistonAt(a, throwOf(pair[0], cylinders));
      const piston = pistons.current[i];
      const rod = rods.current[i];
      const gas = charges.current[i];
      if (piston) piston.position.y = y;
      if (rod) rod.rotation.x = tilt;
      if (gas) {
        gas.position.y = y + CROWN;
        gas.scale.y = Math.max(0.01, HEAD_Y - y - CROWN);
      }
    });

    // Combustion is the subject of the power scene and only a hint in the others.
    const level = Math.max(power, exhaust * 0.75, coolant * 0.18);
    bores.forEach((_x, i) => {
      const id = CHARGES[i];
      const deg = cycleDeg(a, i, cylinders);
      chargeAt(deg, m.gas);
      setGlow(id, m.gas.rgb[0] * level, m.gas.rgb[1] * level, m.gas.rgb[2] * level, m.gas.fill);
      transient.telemetry.strokes[i] = strokeOf(deg);
    });
  });

  const iron = mats.engineIron;
  const alloy = mats.engineAlloy;
  const black = mats.engineBlack;
  const glass = mats.glow;
  /** Same pre-flip as the pipes, for parts that sit off-centre. */
  const z = (v: number) => facing * v;
  const turboMid = (TURBO.turbine + TURBO.compressor) / 2;

  return (
    <group position={position as Vec} rotation={[0, facing > 0 ? 0 : Math.PI, 0]} scale={scale} userData={piece('engine:inside')}>
      {/* ── block and head: glass skin with liners and injectors ── */}
      <mesh geometry={geo.box(length, 0.42, 0.42, 0.03)} material={glass.block} position={[middle, 0.41, 0]} renderOrder={3} />
      <mesh geometry={geo.box(length - 0.02, 0.17, 0.37, 0.03)} material={glass.block} position={[middle, 0.71, 0]} renderOrder={3} />
      {bores.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={geo.cyl(0.078, 0.078, 0.32, 28)} material={glass.block} position={[0, 0.45, 0]} renderOrder={3} />
          <mesh geometry={geo.cylY0(0.012, 0.17, 10)} material={alloy} position={[0, 0.64, 0]} />
          <mesh geometry={geo.cyl(0.012, 0.004, 0.03, 10)} material={black} position={[0, 0.625, 0]} />
        </group>
      ))}

      {/* ── pistons and rods ── */}
      {pairs.map((pair, p) => (
        <group key={`p${p}`} ref={(el) => void (pistons.current[p] = el)} userData={{ ...QUIET_PIVOT, piece: 'engine:pistons' }} position={[0, 0.42, 0]}>
          {pair.map((i) => (
            <group key={i} position={[bores[i], 0, 0]}>
              <mesh geometry={geo.cyl(0.07, 0.07, 0.085, 28)} material={alloy} />
              <mesh geometry={geo.cyl(0.0715, 0.0715, 0.009, 28)} material={black} position={[0, 0.026, 0]} />
              <mesh geometry={geo.cyl(0.0715, 0.0715, 0.009, 28)} material={black} position={[0, 0.008, 0]} />
            </group>
          ))}
          <group ref={(el) => void (rods.current[p] = el)} userData={QUIET_PIVOT}>
            {pair.map((i) => (
              <group key={i} position={[bores[i], 0, 0]}>
                <mesh geometry={geo.box(0.026, CRANK.rod, 0.036, 0.008)} material={alloy} position={[0, -CRANK.rod / 2, 0]} />
                <mesh geometry={geo.cylZ(0.042, 0.032, 22)} material={alloy} position={[0, -CRANK.rod, 0]} rotation={ALONG_X} />
              </group>
            ))}
          </group>
        </group>
      ))}
      {/* the gas between each piston and the head: air, flame, burnt gas */}
      {pairs.map((pair, p) => (
        <group key={`c${p}`} ref={(el) => void (charges.current[p] = el)} userData={QUIET_PIVOT} position={[0, 0.46, 0]} scale={[1, 0.14, 1]}>
          {pair.map((i) => (
            <mesh key={i} geometry={geo.cylY0(0.0685, 1, 28)} material={glass[CHARGES[i]]} position={[bores[i], 0, 0]} renderOrder={3} />
          ))}
        </group>
      ))}

      {/* ── crankshaft with throws and counterweights, flywheel, clutch, input gear ── */}
      <group ref={crank} userData={{ ...QUIET_PIVOT, piece: 'engine:crankshaft' }} position={[0, CRANK.y, 0]}>
        {BEARINGS[cylinders].map((x) => (
          <mesh key={x} geometry={geo.cylZ(0.032, 0.11, 22)} material={alloy} position={[x, 0, 0]} rotation={ALONG_X} />
        ))}
        {bores.map((x, i) => (
          <group key={x} position={[x, 0, 0]} rotation={[throwOf(i, cylinders), 0, 0]}>
            <mesh geometry={geo.cylZ(0.026, 0.07, 20)} material={alloy} position={[0, CRANK.radius, 0]} rotation={ALONG_X} />
            {[-0.042, 0.042].map((dx) => (
              <group key={dx} position={[dx, 0, 0]}>
                <mesh geometry={geo.box(0.02, 0.15, 0.06, 0.008)} material={iron} position={[0, 0.024, 0]} />
                <mesh geometry={geo.box(0.02, 0.06, 0.12, 0.008)} material={iron} position={[0, -0.062, 0]} />
              </group>
            ))}
          </group>
        ))}
        <mesh geometry={geo.cylZ(0.185, 0.045, 48)} material={alloy} position={[-0.7, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={gearGeometry(0.205, 56, 0.022)} material={iron} position={[-0.7, 0, 0]} rotation={ALONG_X} />
        {ring(6, 0.11).map(([y, w], i) => (
          <mesh key={`fb${i}`} geometry={geo.cylZ(0.013, 0.02, 6)} material={black} position={[-0.728, y, w]} rotation={ALONG_X} />
        ))}
        <mesh geometry={geo.cylZ(0.14, 0.018, 40)} material={black} position={[-0.75, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={geo.cylZ(0.125, 0.026, 40)} material={iron} position={[-0.776, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={geo.cylZ(0.022, 0.16, 18)} material={alloy} position={[-0.85, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={gearGeometry(0.072, 20, 0.05)} material={alloy} position={[-0.91, 0, 0]} rotation={ALONG_X} />
        {/* pulley at the radiator end */}
        <mesh geometry={geo.cylZ(0.1, 0.035, 36)} material={black} position={[0.43 + front, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={geo.cylZ(0.03, 0.17, 18)} material={alloy} position={[0.38 + front, 0, 0]} rotation={ALONG_X} />
        {ring(3, 0.06).map(([y, w], i) => (
          <mesh key={`pb${i}`} geometry={geo.cylZ(0.016, 0.04, 14)} material={alloy} position={[0.432 + front, y, w]} rotation={ALONG_X} />
        ))}
      </group>

      {/* ── flywheel housing and gearbox: glass, with the gears inside ── */}
      <mesh geometry={geo.cylZ(0.245, 0.16, 48)} material={glass.block} position={[-0.72, 0.28, 0]} rotation={ALONG_X} renderOrder={3} />
      <mesh geometry={geo.box(0.36, 0.43, 0.34, 0.05)} material={glass.block} position={[-0.99, 0.31, 0]} renderOrder={3} />
      <group ref={layshaft} userData={{ ...QUIET_PIVOT, piece: 'gearbox:gears' }} position={[0, CRANK.y + 0.162, 0]}>
        <mesh geometry={gearGeometry(0.094, 26, 0.05)} material={iron} position={[-0.91, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={gearGeometry(0.066, 18, 0.05)} material={alloy} position={[-1.05, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={geo.cylZ(0.018, 0.3, 16)} material={alloy} position={[-0.98, 0, 0]} rotation={ALONG_X} />
      </group>
      <group ref={output} userData={{ ...QUIET_PIVOT, piece: 'gearbox:gears' }} position={[0, CRANK.y, 0]}>
        <mesh geometry={gearGeometry(0.1, 28, 0.05)} material={iron} position={[-1.05, 0, 0]} rotation={ALONG_X} />
        <mesh geometry={geo.cylZ(0.058, 0.03, 6)} material={alloy} position={[-1.19, 0, 0]} rotation={ALONG_X} />
      </group>

      {/* ── sump, gasket rail, rocker cover ── */}
      <mesh geometry={geo.box(length - 0.06, 0.11, 0.34, 0.03)} material={iron} position={[middle, 0.07, 0]} />
      <mesh geometry={geo.box(length + 0.02, 0.02, 0.43, 0.006)} material={alloy} position={[middle, 0.135, 0]} />
      <mesh geometry={geo.box(length - 0.1, 0.07, 0.17, 0.03)} material={alloy} position={[middle, 0.835, z(-0.03)]} />
      {bores.map((x) => (
        <mesh key={`rb${x}`} geometry={geo.cylZ(0.012, 0.016, 6)} material={black} position={[x, 0.874, z(-0.03)]} rotation={[Math.PI / 2, 0, 0]} />
      ))}

      {/* ── turbocharger: glass volutes, one shaft carrying both wheels ── */}
      {charged && (
        <>
          <mesh geometry={geo.torus(0.072, 0.04)} material={glass.exhaustPipe} position={[TURBO.turbine, TURBO.y, z(TURBO.z)]} rotation={ALONG_X} renderOrder={3} />
          <mesh geometry={geo.torus(0.068, 0.036)} material={glass.intakePipe} position={[TURBO.compressor, TURBO.y, z(TURBO.z)]} rotation={ALONG_X} renderOrder={3} />
          <mesh geometry={geo.cylZ(0.03, 0.07, 20)} material={iron} position={[turboMid, TURBO.y, z(TURBO.z)]} rotation={ALONG_X} />
          <group ref={turbo} userData={{ ...QUIET_PIVOT, piece: 'engine:turbo' }} position={[0, TURBO.y, z(TURBO.z)]}>
            <mesh geometry={geo.cylZ(0.01, 0.24, 12)} material={alloy} position={[turboMid, 0, 0]} rotation={ALONG_X} />
            {[TURBO.turbine, TURBO.compressor].map((x, w) =>
              Array.from({ length: 9 }, (_, i) => (
                <group key={`${w}${i}`} position={[x, 0, 0]} rotation={[(i / 9) * Math.PI * 2, 0, 0]}>
                  <mesh geometry={geo.box(0.034, 0.044, 0.005, 0)} material={w ? alloy : iron} position={[0, 0.03, 0]} rotation={[0, w ? 0.6 : -0.6, 0]} />
                </group>
              )),
            )}
          </group>
        </>
      )}
      <Can from={built.can.from} to={built.can.to} cells={ats ? 7 : 3} />

      <group position={[front, 0, 0]} userData={piece('cooling:radiator')}>
        {/* ── timing cover, water pump, belt, thermostat ── */}
        <mesh geometry={geo.box(0.05, 0.56, 0.36, 0.02)} material={alloy} position={[0.305, 0.46, 0]} />
        <mesh geometry={geo.cylZ(0.085, 0.1, 32)} material={alloy} position={[0.36, SHAFT_Y, 0]} rotation={ALONG_X} />
        {[1, -1].map((s) => (
          <Strut key={`belt${s}`} from={[0.43, CRANK.y, s * 0.097]} to={[0.43, SHAFT_Y, s * 0.077]} radius={0.011} material={black} />
        ))}
        <mesh geometry={geo.cyl(0.052, 0.062, 0.1, 28)} material={alloy} position={[0.36, 0.79, 0]} />
        <mesh geometry={geo.cyl(0.066, 0.066, 0.016, 28)} material={iron} position={[0.36, 0.765, 0]} />

        {/* ── fan, driven by the pump shaft ── */}
        <group ref={fan} userData={QUIET_PIVOT} position={[0, SHAFT_Y, 0]}>
          <mesh geometry={geo.cylZ(0.08, 0.035, 32)} material={black} position={[0.43, 0, 0]} rotation={ALONG_X} />
          <mesh geometry={geo.cylZ(0.022, 0.16, 16)} material={alloy} position={[0.5, 0, 0]} rotation={ALONG_X} />
          <mesh geometry={geo.cylZ(0.065, 0.05, 28)} material={iron} position={[0.58, 0, 0]} rotation={ALONG_X} />
          {Array.from({ length: 7 }, (_, i) => (
            <group key={i} rotation={[(i / 7) * Math.PI * 2, 0, 0]}>
              <mesh geometry={geo.box(0.012, 0.22, 0.095, 0.004)} material={black} position={[0.58, 0.165, 0]} rotation={[0, 0.6, 0]} />
            </group>
          ))}
        </group>
        <mesh geometry={geo.torus(0.315, 0.014)} material={black} position={[0.66, SHAFT_Y, 0]} rotation={ALONG_X} />

        {/* ── radiator: frame, fins, tubes ── */}
        {[1, -1].map((s) => (
          <mesh key={`rf${s}`} geometry={geo.box(0.1, 0.86, 0.025, 0.006)} material={alloy} position={[RADIATOR_X, 0.51, s * (CORE.halfZ + 0.045)]} />
        ))}
        {[0.075, 0.945].map((y) => (
          <mesh key={y} geometry={geo.box(0.1, 0.02, CORE.halfZ * 2 + 0.115, 0.006)} material={alloy} position={[RADIATOR_X, y, 0]} />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <mesh
            key={`fin${i}`}
            geometry={geo.box(0.06, 0.004, CORE.halfZ * 2 + 0.06, 0)}
            material={iron}
            position={[RADIATOR_X, CORE.y0 + 0.02 + (i * (CORE.y1 - CORE.y0 - 0.04)) / 15, 0]}
          />
        ))}
        <CoreTubes />
        <mesh geometry={geo.torus(0.038, 0.007)} material={alloy} position={[0.36, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={geo.torus(0.038, 0.007)} material={alloy} position={[0.36, 0.5, z(0.075)]} />
      </group>

      {/* ── everything that flows, and the glass pipes around it ── */}
      {built.flows.map((p, i) => (
        <mesh key={`f${i}`} geometry={p.geometry} material={mats.flow[p.line]} />
      ))}
      {built.skins.map((p, i) => (
        <mesh key={`s${i}`} geometry={p.geometry} material={glass[p.part]} renderOrder={3} />
      ))}
    </group>
  );
}

/** Glass can between two points with `cells` discs inside (ATS honeycomb or silencer baffles). */
function Can({ from, to, cells }: { from: V3; to: V3; cells: number }) {
  const mats = useMats();
  const axis = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = axis.length();
  const middle: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  return (
    <group position={middle} quaternion={new Quaternion().setFromUnitVectors(FORWARD, axis.normalize())}>
      <mesh geometry={geo.cylZ(0.088, length * 0.86, 40)} material={mats.glow.treatment} rotation={ALONG_X} renderOrder={3} />
      {Array.from({ length: cells }, (_, i) => (
        <mesh
          key={i}
          geometry={geo.torus(0.07, 0.008)}
          material={mats.glow.treatment}
          position={[length * (-0.34 + (0.68 * i) / Math.max(1, cells - 1)), 0, 0]}
          rotation={ALONG_X}
          renderOrder={3}
        />
      ))}
    </group>
  );
}

/** Vertical radiator tubes: coolant enters hot at the top and leaves cold at the bottom. */
function CoreTubes() {
  const mats = useMats();
  const tube = useMemo(
    () =>
      hoseGeometry(
        [
          [0, CORE.y1 + 0.03, 0],
          [0, (CORE.y0 + CORE.y1) / 2, 0],
          [0, CORE.y0 - 0.03, 0],
        ],
        0.0145,
        24,
      ),
    [],
  );
  useEffect(() => () => tube.dispose(), [tube]);
  return (
    <>
      {Array.from({ length: CORE.tubes }, (_, i) => (
        <mesh key={i} geometry={tube} material={mats.flow.core} position={[RADIATOR_X, 0, -CORE.halfZ + (i * CORE.halfZ * 2) / (CORE.tubes - 1)]} />
      ))}
    </>
  );
}
