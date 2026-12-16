import type { CraneHookTool } from '../../../../store/useExperienceStore';
import { FLY_JIB } from '../../../../lib/kinematics';
import { geo } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { Strut } from '../../parts/Strut';

/** Lattice fly jib pinned to the boom head (optional; 1.25 T max per chart). */
export function FlyJib() {
  const mats = useMats();
  const len = FLY_JIB.lengthM;
  const braces = 6;
  return (
    <group rotation={[0, 0, FLY_JIB.offsetRad]}>
      {[
        [0.12, 0.1],
        [0.12, -0.1],
        [-0.12, 0.1],
        [-0.12, -0.1],
      ].map(([y, z], i) => (
        <mesh key={i} geometry={geo.box(len, 0.045, 0.045, 0.008)} material={mats.paint} position={[len / 2, y * (1 - 0.0), z]} />
      ))}
      {Array.from({ length: braces }, (_, i) => (
        <mesh
          key={`b${i}`}
          geometry={geo.box(0.03, 0.3, 0.03, 0.005)}
          material={mats.graphite}
          position={[(i + 0.5) * (len / braces), 0, 0.1]}
          rotation={[0, 0, i % 2 ? 0.6 : -0.6]}
        />
      ))}
      <mesh geometry={geo.cylZ(0.11, 0.08)} material={mats.steel} position={[len, 0, 0]} />
    </group>
  );
}

/** Hook-hung optional attachments: man basket, fork, ram. */
export function CraneHookTools({ tool }: { tool: CraneHookTool }) {
  const mats = useMats();
  if (tool === 'none') return null;

  if (tool === 'manBasket') {
    const w = 1.2;
    const d = 0.9;
    const top = -1.0;
    const floor = -2.05;
    return (
      <group>
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], i) => {
          const x = (sx * w) / 2;
          const z = (sz * d) / 2;
          return (
            <group key={i}>
              {/* sling from the corner up to the hook */}
              <Strut from={[x, top, z]} to={[0, -0.62, 0]} radius={0.008} material={mats.steel} />
              {/* corner post */}
              <mesh geometry={geo.box(0.05, top - floor, 0.05, 0.01)} material={mats.paint} position={[x, (top + floor) / 2, z]} />
            </group>
          );
        })}
        <mesh geometry={geo.box(w, 0.06, d, 0.01)} material={mats.graphite} position={[0, floor, 0]} />
        <mesh geometry={geo.box(w, 0.04, 0.04, 0.01)} material={mats.paint} position={[0, top, d / 2]} />
        <mesh geometry={geo.box(w, 0.04, 0.04, 0.01)} material={mats.paint} position={[0, top, -d / 2]} />
        <mesh geometry={geo.box(0.04, 0.04, d, 0.01)} material={mats.paint} position={[w / 2, top, 0]} />
        <mesh geometry={geo.box(0.04, 0.04, d, 0.01)} material={mats.paint} position={[-w / 2, top, 0]} />
        <mesh geometry={geo.box(w, 0.3, 0.02, 0.005)} material={mats.glass} position={[0, floor + 0.35, d / 2]} />
        <mesh geometry={geo.box(w, 0.3, 0.02, 0.005)} material={mats.glass} position={[0, floor + 0.35, -d / 2]} />
      </group>
    );
  }

  if (tool === 'fork') {
    return (
      <group>
        <mesh geometry={geo.box(0.1, 1.3, 0.1, 0.02)} material={mats.paint} position={[0, -1.3, 0]} />
        <mesh geometry={geo.box(0.12, 0.7, 0.9, 0.02)} material={mats.graphite} position={[0.1, -1.9, 0]} />
        {[-0.28, 0.28].map((z) => (
          <group key={z}>
            <mesh geometry={geo.box(0.08, 0.75, 0.1, 0.01)} material={mats.steel} position={[0.2, -1.9, z]} />
            <mesh geometry={geo.box(1.15, 0.05, 0.1, 0.01)} material={mats.steel} position={[0.78, -2.25, z]} />
          </group>
        ))}
      </group>
    );
  }

  // Ram attachment — horizontal beam with an outboard lifting point.
  return (
    <group>
      <mesh geometry={geo.box(0.08, 0.3, 0.08, 0.01)} material={mats.steel} position={[0, -0.85, 0]} />
      <mesh geometry={geo.box(2.5, 0.2, 0.16, 0.03)} material={mats.paint} position={[0.65, -1.08, 0]} />
      <mesh geometry={geo.box(0.32, 0.36, 0.3, 0.03)} material={mats.graphite} position={[-0.5, -1.12, 0]} />
      <mesh geometry={geo.torus(0.09, 0.025, Math.PI * 1.5)} material={mats.steel} position={[1.85, -1.3, 0]} rotation={[0, 0, Math.PI * 0.75]} />
    </group>
  );
}
