import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, type Mesh } from 'three';
import { createPlumeMaterial } from '../../../shaders/materials';
import { engineDrive } from '../../../shaders/uniforms';
import type { V3 } from '../parts/geometry';

const PUFFS = 34;

/**
 * Exhaust leaving the stack: one instanced draw of camera-facing puffs, animated entirely
 * in the vertex shader. It sits outside the merged rig because it belongs to the air.
 */
export function ExhaustPlume({ origin, direction }: { origin: V3; direction: V3 }) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(createPlumeMaterial, []);
  const geometry = useMemo(() => {
    const quad = new PlaneGeometry(2, 2);
    const g = new InstancedBufferGeometry();
    g.setIndex(quad.index);
    g.setAttribute('position', quad.attributes.position);
    const seeds = new Float32Array(PUFFS * 4);
    // Low-discrepancy seeds: evenly spread start times without visible repetition.
    for (let i = 0; i < PUFFS; i++) {
      seeds[i * 4] = i / PUFFS;
      seeds[i * 4 + 1] = (i * 0.618034) % 1;
      seeds[i * 4 + 2] = (i * 0.754878) % 1;
      seeds[i * 4 + 3] = (i * 0.569841) % 1;
    }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    g.instanceCount = PUFFS;
    return g;
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = direction;
  useEffect(() => {
    material.uniforms.uOrigin.value = [ox, oy, oz];
    material.uniforms.uDirection.value = [dx, dy, dz];
  }, [material, ox, oy, oz, dx, dy, dz]);

  useFrame(() => {
    material.uniforms.uLevel.value = engineDrive.exhaust;
    if (mesh.current) mesh.current.visible = engineDrive.exhaust > 0.01;
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}
