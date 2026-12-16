import { useMemo } from 'react';
import { Quaternion, Vector3, type Material } from 'three';
import { geo, type V3 } from './geometry';

const UP = new Vector3(0, 1, 0);

/** Static rod between two points (slings, braces, links). */
export function Strut({ from, to, radius, material }: { from: V3; to: V3; radius: number; material: Material }) {
  const { len, quat } = useMemo(() => {
    const d = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const l = d.length();
    return { len: l, quat: new Quaternion().setFromUnitVectors(UP, d.normalize()) };
  }, [from, to]);
  return <mesh geometry={geo.cylY0(radius, len, radius > 0.012 ? 14 : 6)} material={material} position={from as [number, number, number]} quaternion={quat} />;
}
