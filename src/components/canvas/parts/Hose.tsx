import { useEffect, useMemo } from 'react';
import type { CircuitId } from '../../../shaders/uniforms';
import { hoseGeometry, type V3 } from './geometry';
import { useMats } from './MachineMaterials';

interface Props {
  points: readonly V3[];
  circuit: CircuitId;
  radius?: number;
}

/**
 * Static hydraulic line rendered with the circuit's flow material. Hoses that
 * cross a moving joint are routed THROUGH the joint's rotation axis and split in
 * two (one per parent), so they stay continuous without per-frame re-meshing.
 */
export function Hose({ points, circuit, radius = 0.022 }: Props) {
  const mats = useMats();
  // Hose paths are declared inline by rigs; key the memo on their content.
  const key = JSON.stringify(points);
  const geometry = useMemo(() => hoseGeometry(JSON.parse(key) as V3[], radius), [key, radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // After the body, so Chapter 2 can draw the lines through it (see setHydraulicsXray).
  return <mesh geometry={geometry} material={mats.hydraulic[circuit].hose} renderOrder={1} />;
}
