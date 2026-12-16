import type { Material } from 'three';
import { geo, type V3 } from './geometry';
import { useMats } from './MachineMaterials';

/** Small hardware that gives flat panels scale. Everything merges into the rig's batches. */

type Axis = 'x' | 'y' | 'z';

/** Rotation that turns geometry built along Z onto the given axis. */
const ALONG: Record<Axis, V3> = { x: [0, Math.PI / 2, 0], y: [Math.PI / 2, 0, 0], z: [0, 0, 0] };

/** Row of hex bolt heads. `axis` is the direction the heads point. */
export function Bolts({ at, axis = 'z', radius = 0.014, material }: { at: readonly V3[]; axis?: Axis; radius?: number; material?: Material }) {
  const mats = useMats();
  return (
    <>
      {at.map((p, i) => (
        <mesh key={i} geometry={geo.cylZ(radius, radius * 1.1, 6)} material={material ?? mats.steel} position={p as [number, number, number]} rotation={ALONG[axis] as [number, number, number]} />
      ))}
    </>
  );
}

/** Evenly spaced points from `a` to `b` inclusive. */
export const along = (a: V3, b: V3, n: number): V3[] =>
  Array.from({ length: n }, (_, i): V3 => {
    const t = n > 1 ? i / (n - 1) : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  });

/** Pivot pin through a joint along Z: painted boss, black cap and centre bolt on both ends. */
export function JointPin({ position = [0, 0, 0], width, radius = 0.06, boss = 'paint' }: { position?: V3; width: number; radius?: number; boss?: 'paint' | 'graphite' | 'blackGloss' }) {
  const mats = useMats();
  return (
    <group position={position as [number, number, number]}>
      <mesh geometry={geo.cylZ(radius * 1.75, width, 32)} material={mats[boss]} />
      <mesh geometry={geo.cylZ(radius, width + 0.03, 28)} material={mats.blackGloss} />
      <mesh geometry={geo.cylZ(radius * 0.34, width + 0.046, 6)} material={mats.steel} />
    </group>
  );
}

/** U-shaped grab handle / lifting loop standing on a surface (opens along X). */
export function GrabLoop({ position, width = 0.2, height = 0.16, radius = 0.013, rotation = [0, 0, 0] }: { position: V3; width?: number; height?: number; radius?: number; rotation?: V3 }) {
  const mats = useMats();
  const r = width / 2;
  return (
    <group position={position as [number, number, number]} rotation={rotation as [number, number, number]}>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={geo.cylY0(radius, height - r, 10)} material={mats.trim} position={[s * r, 0, 0]} />
      ))}
      <mesh geometry={geo.torus(r, radius, Math.PI)} material={mats.trim} position={[0, height - r, 0]} />
    </group>
  );
}

/** Louvred grille: dark recess with angled slats, facing +Z. */
export function Louvres({ position, width, height, slats, rotation = [0, 0, 0] }: { position: V3; width: number; height: number; slats: number; rotation?: V3 }) {
  const mats = useMats();
  return (
    <group position={position as [number, number, number]} rotation={rotation as [number, number, number]}>
      <mesh geometry={geo.box(width, height, 0.008, 0.003)} material={mats.trim} />
      {Array.from({ length: slats }, (_, i) => (
        <mesh key={i} geometry={geo.box(width * 0.95, (height / slats) * 0.5, 0.012, 0.003)} material={mats.graphite} position={[0, height * (-0.5 + (i + 0.5) / slats), 0.008]} rotation={[0.5, 0, 0]} />
      ))}
    </group>
  );
}
