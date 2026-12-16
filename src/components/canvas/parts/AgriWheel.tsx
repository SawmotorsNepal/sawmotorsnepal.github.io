import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, type Group } from 'three';
import { driven } from '../../../lib/stage';
import { PIVOT } from '../batch/bakeRig';
import { agriHub, agriNuts, agriRim, agriTyre, discDepth, sidewallBand, wheelWeight, type AgriWheelKind } from './tractorWheels';
import { CanvasDecal, drawTyreSize } from './CanvasDecals';
import { cached, type V3 } from './geometry';
import { useMats } from './MachineMaterials';

interface Props {
  position: V3;
  /** +1 = right side of the tractor (+z), −1 = left side. */
  side: 1 | -1;
  kind: AgriWheelKind;
  diameter: number;
  width: number;
  rimRatio: number;
  /** Size code on the sidewall. */
  size: string;
  /** Four-cylinder models: planetary covers and yellow nuts. */
  large: boolean;
  /** Cast weight on the disc. */
  weight?: boolean;
  /** Distance this wheel has rolled, in metres. Read every frame, no re-render. */
  getRoll: () => number;
}

/** Two curved strips on the sidewall, above and below the axle, that carry the size code. */
const lettering = (inner: number, outer: number, z: number): BufferGeometry =>
  cached(`sidewall:${inner}:${outer}:${z}`, () => {
    const n = 20;
    const half = 0.62;
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (const middle of [Math.PI / 2, -Math.PI / 2]) {
      const base = position.length / 3;
      for (let i = 0; i <= n; i++) {
        const a = middle + half - (2 * half * i) / n; // clockwise, seen from outside
        for (const [r, v] of [[inner, 0], [outer, 1]] as const) {
          position.push(Math.cos(a) * r, Math.sin(a) * r, z);
          normal.push(0, 0, 1);
          uv.push(i / n, v);
        }
        if (i < n) {
          const o = base + i * 2;
          index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    return g;
  });

/** One wheel of a tractor with everything that turns with it. For steered wheels, mount it in the knuckle. */
export function AgriWheel({ position, side, kind, diameter, width, rimRatio, size, large, weight = false, getRoll }: Props) {
  const mats = useMats();
  const wheel = useRef<Group>(null);
  const band = useMemo(() => sidewallBand(diameter, width, rimRatio), [diameter, width, rimRatio]);
  const code = size.replace('x', '-');

  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = -getRoll() / (diameter / 2) - driven(diameter / 2);
  });

  return (
    <group ref={wheel} userData={PIVOT} position={position as [number, number, number]}>
      <group rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
        <mesh geometry={agriTyre(diameter, width, rimRatio, kind === 'front' ? 'rib' : 'lug', side)} material={mats.rubber} />
        <mesh geometry={agriRim(diameter, width, rimRatio, kind)} material={mats.rim} />
        <mesh geometry={agriHub(diameter, width, rimRatio, kind, large)} material={mats.blackGloss} />
        <mesh geometry={agriNuts(diameter, width, rimRatio, kind, large)} material={large ? mats.zinc : mats.steel} />
        {weight && <mesh geometry={wheelWeight(diameter, rimRatio)} material={mats.blackGloss} position={[0, 0, discDepth(width, kind) + 0.05]} />}
        <CanvasDecal id={`tyre-${code}`} width={band.outer * 1.2} height={band.outer - band.inner} px={1024} draw={drawTyreSize(code)} geometry={lettering(band.inner, band.outer, band.z)} />
      </group>
    </group>
  );
}
