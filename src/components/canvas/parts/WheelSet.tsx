import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { driven } from '../../../lib/stage';
import { PIVOT } from '../batch/bakeRig';
import { hubGeometry, rimGeometry, tyreGeometry, type TreadPattern } from './geometry';
import { useMats } from './MachineMaterials';

export interface WheelDef {
  x: number;
  y: number;
  z: number;
  /** Left-hand wheel: rim dish faces −Z. */
  mirror?: boolean;
}

interface Props {
  /** Wheels that share one axle line (same x and y). */
  wheels: readonly WheelDef[];
  diameter: number;
  width: number;
  pattern?: TreadPattern;
  /** Bead radius as a share of the tyre radius. */
  rimRatio?: number;
  /** Rolling distance in metres (drives spin). Read every frame — no re-render. */
  getRoll: () => number;
}

/**
 * All wheels on one axle line. They roll together, so the whole axle is a single
 * joint spinning about Z. For steered wheels, mount one WheelSet per wheel inside a
 * group that steers about Y.
 */
export function WheelSet({ wheels, diameter, width, pattern = 'block', rimRatio = 0.5, getRoll }: Props) {
  const mats = useMats();
  const axle = useRef<Group>(null);
  const { x, y } = wheels[0];

  useFrame(() => {
    if (axle.current) axle.current.rotation.z = -getRoll() / (diameter / 2) - driven(diameter / 2);
  });

  return (
    <group ref={axle} userData={PIVOT} position={[x, y, 0]}>
      {wheels.map((w) => (
        <group key={w.z} position={[0, 0, w.z]} rotation={[0, w.mirror ? Math.PI : 0, 0]}>
          <mesh geometry={tyreGeometry(diameter, width, pattern, rimRatio)} material={mats.rubber} />
          <mesh geometry={rimGeometry(diameter, width, rimRatio)} material={mats.rim} />
          <mesh geometry={hubGeometry(diameter, width)} material={mats.graphite} />
        </group>
      ))}
    </group>
  );
}
