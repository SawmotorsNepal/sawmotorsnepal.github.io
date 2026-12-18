import { lazy, Suspense, useEffect } from 'react';
import { MACHINES } from '../../../data/machines';
import { useExperienceStore, useStageSpec } from '../../../store/useExperienceStore';

// Rigs are split so each product's code (and, later, its .glb) loads on demand…
const loadCrane = () => import('./crane/CraneRig');
const loadTruck = () => import('./truck/TruckRig');
const loadBackhoe = () => import('./backhoe/BackhoeRig');
const loadCompactor = () => import('./compactor/CompactorRig');
const loadTractor = () => import('./tractor/TractorRig');
const CraneRig = lazy(loadCrane);
const TruckRig = lazy(loadTruck);
const BackhoeRig = lazy(loadBackhoe);
const CompactorRig = lazy(loadCompactor);
const TractorRig = lazy(loadTractor);

// Start fetching the machine of this page while the canvas boots.
const LOADERS = { crane: loadCrane, truck: loadTruck, backhoe: loadBackhoe, compactor: loadCompactor, tractor: loadTractor };
void LOADERS[MACHINES[useExperienceStore.getState().activeProduct].kind]();

/** …and the others are prefetched at idle so a product click never shows an empty stage. */
function usePrefetchRigs() {
  useEffect(() => {
    const prefetch = () => void Promise.all(Object.values(LOADERS).map((load) => load())).catch(() => undefined);
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(prefetch, { timeout: 6000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(prefetch, 1500);
    return () => clearTimeout(id);
  }, []);
}

/**
 * Mounts exactly one rig. `key={product}` guarantees a product switch tears the old
 * rig down and mounts the new one fresh, so no kinematic state can leak between
 * machines. Re-selecting the SAME product keeps the rig mounted and relies on the
 * Director's snap to reset it.
 */
export function MachineSwitch() {
  const product = useExperienceStore((s) => s.activeProduct);
  const spec = useStageSpec();
  usePrefetchRigs();
  return (
    <Suspense fallback={null}>
      {spec.kind === 'crane' && <CraneRig key={product} spec={spec} />}
      {spec.kind === 'truck' && <TruckRig key={product} spec={spec} />}
      {spec.kind === 'backhoe' && <BackhoeRig key={product} spec={spec} />}
      {spec.kind === 'compactor' && <CompactorRig key={product} spec={spec} />}
      {spec.kind === 'tractor' && <TractorRig key={product} spec={spec} />}
    </Suspense>
  );
}
