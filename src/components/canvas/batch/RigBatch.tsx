import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Group } from 'three';
import { stage, wake } from '../../../lib/stage';
import { useExperienceStore } from '../../../store/useExperienceStore';
import { bakeRig, type BakedRig } from './bakeRig';
import { bakePieces, explorer } from '../explorer/explorer';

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

  // Spare parts pages: merged by area in the pose of rest, a few frames after the rig has
  // changed (the drive of a tractor). The old one stays on stage until then.
  const pieces = useRef<{ frames: number; rig: BakedRig | null }>({ frames: 0, rig: null });
  useLayoutEffect(() => {
    if (!explorer.active) return;
    pieces.current.frames = 0;
    wake();
  });
  useFrame(() => {
    const p = pieces.current;
    if (!explorer.active || p.frames >= 4) return;
    if (++p.frames < 4) {
      wake();
      return;
    }
    const old = p.rig;
    const rig = bakePieces(source);
    rig.draft(!stage.painted);
    scene.add(rig.object);
    activeRig.current = rig;
    p.rig = rig;
    old?.dispose();
    explorer.onReady?.(!old);
    wake();
  });
  useEffect(
    () => () => {
      const rig = pieces.current.rig;
      if (!rig) return;
      if (activeRig.current === rig) activeRig.current = null;
      rig.dispose();
    },
    [],
  );

  useLayoutEffect(() => {
    if (explorer.active) return;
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
