import { useLayoutEffect, useMemo, type ReactNode } from 'react';
import { createPortal, useThree } from '@react-three/fiber';
import { Group } from 'three';
import { stage, wake } from '../../../lib/stage';
import { useExperienceStore } from '../../../store/useExperienceStore';
import { bakeRig, type BakedRig } from './bakeRig';

/** The rig currently on stage; read by the render loop. */
export const activeRig: { current: BakedRig | null } = { current: null };

/**
 * Renders its children as merged geometry (see `bakeRig`). The children mount into
 * a detached group, so React and the animation code treat them normally while the
 * renderer never visits them.
 *
 * Re-bakes whenever the owning rig re-renders, i.e. when an attachment, tyre set or
 * boom variant changes. Per-frame motion never re-renders, so it never re-bakes.
 */
export function RigBatch({ children }: { children: ReactNode }) {
  const scene = useThree((s) => s.scene);
  const source = useMemo(() => new Group(), []);
  useExperienceStore((s) => s.engineBuilt); // the engine joins later: bake once more

  useLayoutEffect(() => {
    const rig = bakeRig(source);
    rig.draft(!stage.painted);
    scene.add(rig.object);
    activeRig.current = rig;
    wake();
    return () => {
      if (activeRig.current === rig) activeRig.current = null;
      rig.dispose();
    };
  });

  return createPortal(children, source);
}
