import { machineName, metaOf, parsePath, pathOf, type Route } from '../data/routes';
import { MACHINES, type ProductId } from '../data/machines';
import { tractorModel, type DriveType, type TractorModelId } from '../data/tractors';
import { brandOf, type BrandId } from '../data/brands';
import { useExperienceStore } from '../store/useExperienceStore';

/**
 * Addresses and the browser's back button. The site is one document, so the 3D stage stays
 * loaded; every address also exists as a finished HTML page of its own.
 */

const show = (r: Route) => {
  const s = useExperienceStore.getState();
  if (r.page === 'home') s.showHome();
  else if (r.page === 'brand') s.showBrand(r.brand);
  else s.selectProduct(r.id, r.model);
  document.title = metaOf(r).title;
};

/** Scroll position to restore when the front page is shown again (read by HomeScroll). */
export const returnTo = { y: 0 };

export function go(r: Route): void {
  // The story continues where the visitor left it, so remember the place on this entry.
  history.replaceState({ y: window.scrollY }, '');
  const path = pathOf(r);
  if (path !== location.pathname) history.pushState({ y: 0 }, '', path);
  returnTo.y = 0;
  show(r);
}

/** Every product click in the site: new address, then Chapter 1. */
export const openProduct = (id: ProductId, model?: TractorModelId): void => go({ page: 'product', id, model });
export const openBrand = (brand: BrandId): void => go({ page: 'brand', brand });
export const openHome = (): void => go({ page: 'home' });

/** Model or drive switch inside a chapter: the address follows, the story stays where it is. */
export function switchTractor(model: TractorModelId, drive: DriveType): void {
  const s = useExperienceStore.getState();
  s.setTractor(model, drive);
  const r: Route = { page: 'product', id: s.activeProduct, model };
  history.replaceState(history.state, '', pathOf(r));
  document.title = metaOf(r).title;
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
    show(parsePath(location.pathname));
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}

/** Name of the machine on stage, for enquiries. */
export const useMachineName = (): string => useExperienceStore((s) => machineName(s.activeProduct, s.tractor));
/** Short name of the machine on stage, for tight places. */
export const useModelName = (): string => useExperienceStore((s) => (MACHINES[s.activeProduct].kind === 'tractor' ? tractorModel(s.tractor).name : MACHINES[s.activeProduct].model));
export const useBrand = (): BrandId => useExperienceStore((s) => brandOf(s.activeProduct));
