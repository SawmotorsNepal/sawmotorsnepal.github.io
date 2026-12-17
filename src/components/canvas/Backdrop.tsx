import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry } from 'three';
import { framing } from '../../lib/freeArea';
import { createBackdropMaterial } from '../../shaders/materials';
import { BG_COLOR } from './Ground';

/** Where the subject sits on screen; written by <CameraRig>, which frames it. */
export const backdrop = { x: 0.62, y: 0.52 };

/** Lit studio wall behind the machine (one screen-covering triangle). */
export function Backdrop() {
  const material = useMemo(() => createBackdropMaterial(BG_COLOR), []);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      material.dispose();
      geometry.dispose();
    },
    [material, geometry],
  );
  useFrame(({ size }) => {
    material.uniforms.uCentre.value = [backdrop.x, backdrop.y];
    material.uniforms.uAspect.value = size.width / Math.max(1, size.height);
    material.uniforms.uSpan.value = framing.beyond;
  });
  return <mesh name="backdrop" geometry={geometry} material={material} renderOrder={-10} frustumCulled={false} />;
}
