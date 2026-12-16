import { useImperativeHandle, useRef, type Ref } from 'react';
import { Vector3, type Group, type Mesh } from 'three';
import type { CircuitId } from '../../../shaders/uniforms';
import { PIVOT } from '../batch/bakeRig';
import { geo } from './geometry';
import { useMats } from './MachineMaterials';

export interface CylinderHandle {
  /** Place the cylinder between two points expressed in the PARENT's space. */
  set(base: Vector3, rodEnd: Vector3): void;
}

interface Props {
  ref?: Ref<CylinderHandle>;
  radius: number;
  barrelLength: number;
  rodLength: number;
  circuit: CircuitId;
  barrel?: 'paint' | 'graphite';
}

const UP = new Vector3(0, 1, 0);
const dir = new Vector3();

/**
 * Double-acting hydraulic cylinder: painted barrel, chrome rod and an additive
 * pressure sleeve driven by the circuit's hydraulic-flow material. Imperative
 * `set()` is called from the owning rig's useFrame — no React re-render per frame.
 */
export function HydraulicCylinder({ ref, radius, barrelLength, rodLength, circuit, barrel = 'graphite' }: Props) {
  const mats = useMats();
  const group = useRef<Group>(null);
  const rod = useRef<Mesh>(null);

  useImperativeHandle(
    ref,
    () => ({
      set(base, rodEnd) {
        const g = group.current;
        const r = rod.current;
        if (!g || !r) return;
        dir.subVectors(rodEnd, base);
        const len = dir.length();
        if (len < 1e-5) return;
        dir.multiplyScalar(1 / len);
        g.position.copy(base);
        g.quaternion.setFromUnitVectors(UP, dir);
        r.position.y = Math.max(0, len - rodLength);
      },
    }),
    [rodLength],
  );

  return (
    <group ref={group} userData={PIVOT}>
      <mesh geometry={geo.cylY0(radius, barrelLength)} material={mats[barrel]} />
      <mesh geometry={geo.cylY0(radius * 1.18, 0.08)} material={mats.steel} />
      <mesh geometry={geo.sleeve(radius * 1.16, barrelLength)} material={mats.hydraulic[circuit].sleeve} renderOrder={3} />
      <mesh ref={rod} userData={PIVOT} geometry={geo.cylY0(radius * 0.55, rodLength)} material={mats.chrome} />
    </group>
  );
}

/** Pick barrel/rod lengths so the rod never leaves the barrel over the stroke. */
export function cylinderLengths(minLen: number, maxLen: number) {
  const each = Math.max(minLen * 0.97, (maxLen + 0.08) / 2);
  return { barrelLength: Math.min(each, minLen * 0.98), rodLength: each };
}
