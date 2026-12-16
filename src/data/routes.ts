import { BRAND_ORDER, BRANDS, type BrandId } from './brands';
import { COMPANY } from './company';
import { FORMA_ORDER, MACHINES, type FormaId, type ProductId } from './machines';
import { ALL_TRACTORS, productOfModel, tractorModel, type TractorModelId } from './tractors';

/** Every address of the site. Each one is delivered as finished HTML (vite.prerender.ts). */
export type Route = { page: 'home' } | { page: 'brand'; brand: BrandId } | { page: 'product'; id: ProductId; model?: TractorModelId };

const FORMA_SLUGS: Record<FormaId, string> = { fc15: 'fc-15', fc21: 'fc-21', fbl: 'fbl-96-100', fsd: 'fsd-115-124' };

export function pathOf(r: Route): string {
  switch (r.page) {
    case 'home':
      return '/';
    case 'brand':
      return `/${r.brand}/`;
    case 'product': {
      const m = MACHINES[r.id];
      if (m.kind !== 'tractor') return `/forma/${FORMA_SLUGS[m.id]}/`;
      return `/ace/${tractorModel(r.model ?? m.models[0].id).slug}/`;
    }
  }
}

/** Unknown addresses open the front page. */
export function parsePath(path: string): Route {
  const [brand, slug] = path.toLowerCase().split('/').filter(Boolean);
  if (!BRAND_ORDER.includes(brand as BrandId)) return { page: 'home' };
  if (brand === 'forma') {
    const id = FORMA_ORDER.find((f) => FORMA_SLUGS[f] === slug);
    return id ? { page: 'product', id } : { page: 'brand', brand };
  }
  const model = ALL_TRACTORS.find((m) => m.slug === slug);
  return model ? { page: 'product', id: productOfModel(model.id), model: model.id } : { page: 'brand', brand: 'ace' };
}

export const ALL_ROUTES: readonly Route[] = [
  { page: 'home' },
  ...BRAND_ORDER.map((brand): Route => ({ page: 'brand', brand })),
  ...FORMA_ORDER.map((id): Route => ({ page: 'product', id })),
  ...ALL_TRACTORS.map((m): Route => ({ page: 'product', id: productOfModel(m.id), model: m.id })),
];

/** Name of the machine on a product page, as it appears in titles and enquiries. */
export function machineName(id: ProductId, model?: TractorModelId): string {
  const m = MACHINES[id];
  if (m.kind !== 'tractor') return m.name;
  const { name } = tractorModel(model ?? m.models[0].id);
  return name.startsWith('ACE') ? name : `ACE ${name}`;
}

/** Browser title and the text that search engines and link previews show. */
export function metaOf(r: Route): { title: string; description: string } {
  switch (r.page) {
    case 'home':
      return {
        title: `${COMPANY.name}: ${COMPANY.headline}`,
        description: `${COMPANY.name}, ${COMPANY.corporateOffice.address}. ${COMPANY.role}: sales, spare parts, service and repair, and rental.`,
      };
    case 'brand':
      return r.brand === 'forma'
        ? {
            title: `FORMA cranes, backhoe loader and soil compactor in Nepal | ${COMPANY.name}`,
            description: 'FORMA FC-15 and FC-21 4x4 hydraulic cranes, FBL 96 / FBL 100 backhoe loader and FSD 115 / FSD 124 soil compactor in interactive 3D, with every published figure.',
          }
        : {
            title: `ACE tractors from 26 to 98 HP in Nepal | ${COMPANY.name}`,
            description: `${ALL_TRACTORS.length} ACE tractors in interactive 3D: ${ALL_TRACTORS.map((m) => m.name).join(', ')}. Compare every published figure.`,
          };
    case 'product': {
      const m = MACHINES[r.id];
      const name = machineName(r.id, r.model);
      if (m.kind !== 'tractor') return { title: `${name}, ${m.title} | ${COMPANY.name}`, description: `${name}: ${m.title} in interactive 3D, with the verified specification. Sales, spare parts and service in Nepal by ${COMPANY.name}.` };
      const t = tractorModel(r.model ?? m.models[0].id);
      return {
        title: `${name}, ${t.engine.powerHp} HP tractor | ${COMPANY.name}`,
        description: `${name}: ${t.highlight}. ${t.engine.powerHp} HP, ${t.engine.cylinders} cylinders. 3D tour and verified specification. Sales, spare parts and service in Nepal by ${COMPANY.name}.`,
      };
    }
  }
}

/** Landing machine of a brand's first screen. */
export const LANDING: Record<BrandId, ProductId> = { forma: 'fc15', ace: 'ace50' };
export const brandName = (brand: BrandId) => BRANDS[brand].name;
