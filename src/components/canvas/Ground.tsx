import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { createGroundMaterial } from '../../shaders/materials';
import { transient } from '../../store/useExperienceStore';
import { dampFactor } from '../../lib/tracks';
import { frameDelta, play } from '../../lib/stage';

/**
 * Written every frame by the active rig: the backhoe fades the floor while digging, the
 * tractor lets it slide past while it pulls its implement (metres driven).
 */
export const groundState = { opacity: 1, slide: 0 };

export const BG_COLOR = '#0a0c0f';

export function Ground() {
  const material = useMemo(() => createGroundMaterial(), []);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, dt) => {
    const u = material.uniforms.uOpacity;
    material.uniforms.uSlide.value = groundState.slide + play.metres;
    u.value = transient.snapThisFrame ? groundState.opacity : u.value + (groundState.opacity - u.value) * dampFactor(6, frameDelta(dt));
  });

  return (
    <mesh name="floor" rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={-1}>
      <planeGeometry args={[140, 140]} />
    </mesh>
  );
}
