import { machineName, metaOf, parsePath, pathOf, type Route } from '../data/routes';
import type { CraneModelId, ModelId, ProductId } from '../data/machines';
import { tractorModel, type DriveType, type TractorModelId } from '../data/tractors';
import { brandOf, type BrandId } from '../data/brands';
import { modelOnStage, useExperienceStore, useStageSpec } from '../store/useExperienceStore';

/**
 * Addresses and the browser's back button. The site is one document, so the 3D stage stays
 * loaded; every address also exists as a finished HTML page of its own.
 */

const show = (r: Route) => {
  const s = useExperienceStore.getState();
  if (r.page === 'home') s.showHome();
  else if (r.page === 'brand') s.showBrand(r.brand);
  else if (r.page === 'product') s.selectProduct(r.id, r.model);
  document.title = metaOf(r).title;
};

/**
 * The spare parts pages are documents of their own, one per machine: going to, from or between
 * them loads the page. Only the main site changes its page in place.
 */
const crosses = (r: Route) => r.page === 'parts' || parsePath(location.pathname).page === 'parts';

/** Scroll position to restore when the front page is shown again (read by HomeScroll). */
export const returnTo = { y: 0 };

export function go(r: Route): void {
  const path = pathOf(r);
  if (crosses(r)) {
    // The page that is open already, at its start: nothing to load.
    if (path === location.pathname && !location.hash) window.scrollTo({ top: 0, behavior: 'smooth' });
    else location.assign(path);
    return;
  }
  // The story continues where the visitor left it, so remember the place on this entry.
  history.replaceState({ y: window.scrollY }, '');
  if (path !== location.pathname) history.pushState({ y: 0 }, '', path);
  returnTo.y = 0;
  show(r);
}

/** Every product click in the site: new address, then Chapter 1. */
export const openProduct = (id: ProductId, model?: ModelId): void => go({ page: 'product', id, model });
export const openBrand = (brand: BrandId): void => go({ page: 'brand', brand });
export const openHome = (): void => go({ page: 'home' });

/** Model or drive switch inside a chapter: the address follows, the story stays where it is. */
function stay(model: ModelId) {
  const r: Route = { page: 'product', id: useExperienceStore.getState().activeProduct, model };
  history.replaceState(history.state, '', pathOf(r));
  document.title = metaOf(r).title;
}
export function switchTractor(model: TractorModelId, drive: DriveType): void {
  useExperienceStore.getState().setTractor(model, drive);
  stay(model);
}
export function switchCrane(model: CraneModelId): void {
  useExperienceStore.getState().setCrane(model);
  stay(model);
}

/** Click handler for real links: plain clicks stay in the page, all others do what links do. */
export const follow = (r: Route) => ({
  href: pathOf(r),
  onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    go(r);
  },
});

export function listenToHistory(): () => void {
  const onPop = (e: PopStateEvent) => {
    returnTo.y = (e.state as { y?: number } | null)?.y ?? 0;
    const r = parsePath(location.pathname);
    // Back from a spare parts address that was reached inside this document: load it.
    if (r.page === 'parts') location.reload();
    else show(r);
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}

/** Name of the machine on stage, for enquiries. */
export const useMachineName = (): string => useExperienceStore((s) => machineName(s.activeProduct, modelOnStage(s)));
/** Short name of the machine on stage, for tight places. */
export function useModelName(): string {
  const spec = useStageSpec();
  const tractor = useExperienceStore((s) => s.tractor);
  return spec.kind === 'tractor' ? tractorModel(tractor).name : spec.model;
}
export const useBrand = (): BrandId => useExperienceStore((s) => brandOf(s.activeProduct));
