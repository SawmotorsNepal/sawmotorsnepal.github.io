import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { holdAwake } from '../../../lib/stage';
import { PIVOT } from '../batch/bakeRig';
import { geo, plate, sheet, type Corner, type V3 } from './geometry';
import { useMats } from './MachineMaterials';
import { InstrumentCluster } from './CanvasDecals';
import { Strut } from './Strut';

const zs = [1, -1] as const;
type Vec = [number, number, number];

export interface CabShellProps {
  /** Side outline of the cab, x forward, y up. */
  outline: readonly Corner[];
  /** Glazed openings in the side frames. */
  windows: readonly (readonly Corner[])[];
  /** Painted panels set into the side frames. */
  infill?: readonly (readonly Corner[])[];
  /** Outer half width at two heights: [y0, z0, y1, z1]. The sides lean between them. */
  halfWidth: readonly [number, number, number, number];
  /** Thickness of the side frames. */
  post?: number;
  /** Glass across the width, as polylines from bottom to top (windscreen, rear window). */
  glazing: readonly (readonly Corner[])[];
  /** Centre bars on the windscreen: share of the half width, or none. */
  frames?: 'trim' | 'blackGloss';
}

/** Split a polyline so that its first and last `size` metres can be drawn as frame. */
function edges(points: readonly Corner[], size: number): { start: Corner[]; end: Corner[] } {
  const cut = (list: readonly Corner[]): Corner[] => {
    const out: Corner[] = [list[0]];
    let left = size;
    for (let i = 1; i < list.length; i++) {
      const [ax, ay] = list[i - 1];
      const [bx, by] = list[i];
      const l = Math.hypot(bx - ax, by - ay);
      if (l >= left) {
        out.push([ax + ((bx - ax) * left) / l, ay + ((by - ay) * left) / l]);
        return out;
      }
      out.push(list[i]);
      left -= l;
    }
    return out;
  };
  return { start: cut(points), end: cut([...points].reverse()).reverse() };
}

/**
 * Glazed ROPS cab built from its side view: two leaning side frames with openings, tinted
 * panes set into them, and curved glass across the width. Roof, floor and lamps are added
 * by each machine, because that is where the cabs differ.
 */
export function CabShell({ outline, windows, infill = [], halfWidth, post = 0.06, glazing, frames = 'trim' }: CabShellProps) {
  const mats = useMats();
  const [y0, z0, y1, z1] = halfWidth;
  // Sheets are modelled 2 m wide, so the taper is simply the half width at each height.
  const taper = [y0, z0 - post * 0.5, y1, z1 - post * 0.5] as const;
  return (
    <group>
      {zs.map((s) => {
        const lean = [y0, s * (z0 - post / 2), y1, s * (z1 - post / 2)] as const;
        return (
          <group key={s}>
            <mesh geometry={plate(outline, post, { bevel: 0.008, holes: windows, lean })} material={mats[frames]} />
            {windows.map((w, i) => (
              <mesh key={`w${i}`} geometry={plate(w, 0.008, { bevel: 0, lean })} material={mats.glass} renderOrder={1} />
            ))}
            {infill.map((w, i) => (
              <mesh key={`i${i}`} geometry={plate(w, post * 1.16, { bevel: 0.006, lean })} material={mats.paint} />
            ))}
          </group>
        );
      })}
      {glazing.map((line, i) => {
        const { start, end } = edges(line, 0.05);
        return (
          <group key={i}>
            <mesh geometry={sheet(line, 0.008, 2, { taper })} material={mats.glass} renderOrder={1} />
            <mesh geometry={sheet(start, 0.035, 2, { taper })} material={mats[frames]} />
            <mesh geometry={sheet(end, 0.035, 2, { taper })} material={mats[frames]} />
          </group>
        );
      })}
    </group>
  );
}

/** Suspended seat: base, cushion, backrest with side bolsters, armrests. Origin on the floor. */
export function OperatorSeat({ position, height = 0.48, facing = 1 }: { position: V3; height?: number; facing?: 1 | -1 }) {
  const mats = useMats();
  return (
    <group position={position as Vec} rotation={[0, facing > 0 ? 0 : Math.PI, 0]}>
      <mesh geometry={geo.box(0.34, height - 0.1, 0.3, 0.03)} material={mats.graphite} position={[0, (height - 0.1) / 2, 0]} />
      <mesh geometry={plate([[-0.24, 0, 0.04], [0.26, 0, 0.05], [0.26, 0.1, 0.05], [0.16, 0.13, 0.06], [-0.24, 0.1, 0.04]], 0.46, { bevel: 0.03 })} material={mats.interior} position={[0, height - 0.08, 0]} />
      <mesh geometry={plate([[-0.06, 0, 0.04], [0.07, 0.02, 0.04], [-0.03, 0.6, 0.06], [-0.14, 0.58, 0.05]], 0.44, { bevel: 0.03 })} material={mats.interior} position={[-0.2, height - 0.02, 0]} />
      {zs.map((s) => (
        <mesh key={s} geometry={geo.box(0.3, 0.045, 0.06, 0.02)} material={mats.interior} position={[0.0, height + 0.2, s * 0.26]} />
      ))}
    </group>
  );
}

/** Steering column with wheel. `tilt` leans it towards the operator (who sits at −x). */
export function SteeringColumn({ position, length = 0.5, tilt = 0.5, radius = 0.185 }: { position: V3; length?: number; tilt?: number; radius?: number }) {
  const mats = useMats();
  return (
    <group position={position as Vec} rotation={[0, 0, tilt]}>
      <mesh geometry={geo.cylY0(0.032, length, 14)} material={mats.interior} />
      <group position={[0, length, 0]}>
        <mesh geometry={geo.torus(radius, 0.017)} material={mats.interior} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={geo.cyl(0.045, 0.06, 0.05, 18)} material={mats.graphite} />
        {/* one spoke towards the operator: the gap above it leaves the instruments in view */}
        {[Math.PI / 3, Math.PI, -Math.PI / 3].map((a) => (
          <mesh key={a} geometry={geo.box(radius, 0.014, 0.03, 0.005)} material={mats.interior} position={[(Math.cos(a) * radius) / 2, 0, (Math.sin(a) * radius) / 2]} rotation={[0, -a, 0]} />
        ))}
      </group>
    </group>
  );
}

/** Row of control levers with ball tops. */
export function Levers({ at, height = 0.2, lean = 0 }: { at: readonly V3[]; height?: number; lean?: number }) {
  const mats = useMats();
  return (
    <>
      {at.map((p, i) => (
        <group key={i} position={p as Vec} rotation={[0, 0, lean]}>
          <mesh geometry={geo.cylY0(0.008, height, 8)} material={mats.steel} />
          <mesh geometry={geo.sphere(0.024, 12)} material={mats.interior} position={[0, height, 0]} />
        </group>
      ))}
    </>
  );
}

/** Dashboard block with the digital instrument cluster facing the operator. */
export function Dashboard({ position, width, face }: { position: V3; width: number; face?: 'forma' | 'ace' }) {
  const mats = useMats();
  return (
    <group position={position as Vec}>
      <mesh geometry={plate([[-0.1, -0.22, 0.03], [0.1, -0.22, 0.03], [0.1, 0.02, 0.03], [0.02, 0.13, 0.04], [-0.09, 0.02, 0.03]], width, { bevel: 0.015 })} material={mats.interior} />
      <group position={[-0.042, 0.087, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <group rotation={[-0.78, 0, 0]}>
          <InstrumentCluster width={0.36} height={0.155} face={face} />
        </group>
      </group>
    </group>
  );
}

/** Rectangular work lamp. Faces +x; `yaw` and `pitch` aim it. */
export function WorkLamp({ position, yaw = 0, pitch = 0, size = [0.1, 0.11, 0.15] }: { position: V3; yaw?: number; pitch?: number; size?: V3 }) {
  const mats = useMats();
  const [d, h, w] = size;
  return (
    <group position={position as Vec} rotation={[0, yaw, pitch]}>
      <mesh geometry={plate([[-d / 2, -h * 0.34, 0.02], [d / 2, -h / 2, 0.015], [d / 2, h / 2, 0.015], [-d / 2, h * 0.34, 0.02]], w, { bevel: 0.012 })} material={mats.trim} />
      <mesh geometry={geo.box(0.008, h * 0.76, w * 0.82, 0.003)} material={mats.lamp} position={[d / 2 + 0.002, 0, 0]} />
    </group>
  );
}

/** Mirror: rounded black shell with a bright face towards the operator (−x). */
export function Mirror({ position, height = 0.26, width = 0.17, yaw = 0 }: { position: V3; height?: number; width?: number; yaw?: number }) {
  const mats = useMats();
  const h = height / 2;
  const w = width / 2;
  const face: Corner[] = [[-w, -h, 0.04], [w, -h, 0.04], [w, h, 0.04], [-w, h, 0.04]];
  return (
    <group position={position as Vec} rotation={[0, yaw + Math.PI / 2, 0]}>
      <mesh geometry={plate(face, 0.05, { bevel: 0.018 })} material={mats.trim} />
      <mesh geometry={plate(face.map(([x, y]): Corner => [x * 0.84, y * 0.88, 0.03]), 0.004, { bevel: 0 })} material={mats.chrome} position={[0, 0, -0.025]} />
    </group>
  );
}

/** Beacon: amber dome on a black foot. `on` lights it and sets it turning. */
export function Beacon({ position, on }: { position: V3; on: boolean }) {
  const mats = useMats();
  const ref = useRef<Group>(null);
  useFrame((state) => {
    if (on && ref.current) ref.current.rotation.y = state.clock.elapsedTime * 7;
  });
  useEffect(() => (on ? holdAwake() : undefined), [on]);
  return (
    <group position={position as Vec}>
      <mesh geometry={geo.cylY0(0.075, 0.05, 24)} material={mats.trim} />
      <group ref={ref} userData={PIVOT} position={[0, 0.05, 0]}>
        <mesh geometry={geo.cyl(0.05, 0.064, 0.12, 24)} material={on ? mats.beacon : mats.reflector} position={[0, 0.06, 0]} />
        {on && <mesh geometry={geo.box(0.005, 0.1, 0.12, 0)} material={mats.lamp} position={[0, 0.06, 0]} />}
      </group>
    </group>
  );
}

/** Telematics mast: antenna with a pulsing signal ring. */
export function TelematicsMast({ position }: { position: V3 }) {
  const mats = useMats();
  const ring = useRef<Group>(null);
  useFrame((state) => {
    if (ring.current) ring.current.scale.setScalar(1 + ((state.clock.elapsedTime * 0.8) % 1) * 2.5);
  });
  useEffect(() => holdAwake(), []);
  return (
    <group position={position as Vec}>
      <mesh geometry={geo.cylY0(0.012, 0.3)} material={mats.trim} />
      <mesh geometry={geo.sphere(0.028)} material={mats.lamp} position={[0, 0.31, 0]} />
      <group ref={ring} userData={PIVOT} position={[0, 0.31, 0]}>
        <mesh geometry={geo.torus(0.06, 0.004)} material={mats.beacon} rotation={[Math.PI / 2, 0, 0]} />
      </group>
    </group>
  );
}

/** Bent tube through the given points (mirror arms, handrails). */
export function Tube({ points, radius = 0.014 }: { points: readonly V3[]; radius?: number }) {
  const mats = useMats();
  return (
    <>
      {points.slice(1).map((p, i) => (
        <group key={i}>
          <Strut from={points[i]} to={p} radius={radius} material={mats.trim} />
          <mesh geometry={geo.sphere(radius, 10)} material={mats.trim} position={p as Vec} />
        </group>
      ))}
    </>
  );
}
