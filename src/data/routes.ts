import { BRAND_ORDER, BRANDS, brandOf, type BrandId } from './brands';
import { COMPANY } from './company';
import { ALL_CRANES, ALL_FORMA, FETC, MACHINES, productOfForma, type CraneModelId, type FormaId, type FormaSpec, type ModelId, type ProductId } from './machines';
import { ALL_TRACTORS, productOfModel, type TractorModel, type TractorModelId } from './tractors';

/** Every address of the site. Each one is delivered as finished HTML (vite.prerender.ts). */
export type Route = { page: 'home' } | { page: 'brand'; brand: BrandId } | { page: 'product'; id: ProductId; model?: ModelId } | { page: 'parts'; id?: ProductId; model?: ModelId };
/** A page about one machine: its story, or its spare parts. */
export type MachineRoute = Extract<Route, { page: 'product' | 'parts' }>;

const FORMA_SLUGS: Record<CraneModelId | Exclude<FormaId, 'crane'>, string> = {
  fc15: 'fc-15',
  fe150: 'fe-150',
  fc21: 'fc-21',
  fe210: 'fe-210',
  fex360: 'fex-360',
  fe250: 'fe-250',
  fe300: 'fe-300',
  fetc: 'fetc-800',
  fbl: 'fbl-96-100',
  fsd: 'fsd-115-124',
};

/** The crane or tractor that a product address names; without a name the first one of its class. */
const craneOf = (model?: ModelId) => ALL_CRANES.find((m) => m.id === model) ?? ALL_CRANES[0];
const tractorOf = (models: readonly TractorModel[], model?: ModelId) => models.find((m) => m.id === model) ?? models[0];
/** Address of one FORMA machine. */
export const formaRoute = (m: FormaSpec): Route => ({ page: 'product', id: productOfForma(m), model: m.kind === 'crane' ? m.id : undefined });
export const tractorRoute = (id: TractorModelId): Route => ({ page: 'product', id: productOfModel(id), model: id });

export function pathOf(r: Route): string {
  switch (r.page) {
    case 'home':
      return '/';
    case 'brand':
      return `/${r.brand}/`;
    case 'product':
      return `/${brandOf(r.id)}/${slugOf(r.id, r.model)}/`;
    case 'parts':
      return r.id ? `/parts/${slugOf(r.id, r.model)}/` : '/parts/';
  }
}

/** Last part of a machine's address: "fc-21", "di-550-ng". Unique across both brands. */
export function slugOf(id: ProductId, model?: ModelId): string {
  const m = MACHINES[id];
  if (m.kind === 'crane') return FORMA_SLUGS[craneOf(model).id];
  if (m.kind !== 'tractor') return FORMA_SLUGS[m.id];
  return tractorOf(m.models, model).slug;
}

/** Unknown addresses open the front page. */
export function parsePath(path: string): Route {
  const [brand, slug] = path.toLowerCase().split('/').filter(Boolean);
  if (brand === 'parts') {
    const machine = PRODUCT_ROUTES.find((r) => slugOf(r.id, r.model) === slug);
    return machine ? { page: 'parts', id: machine.id, model: machine.model } : { page: 'parts' };
  }
  if (!BRAND_ORDER.includes(brand as BrandId)) return { page: 'home' };
  if (brand === 'forma') {
    const m = ALL_FORMA.find((f) => FORMA_SLUGS[f.id] === slug);
    return m ? formaRoute(m) : { page: 'brand', brand };
  }
  const model = ALL_TRACTORS.find((m) => m.slug === slug);
  return model ? tractorRoute(model.id) : { page: 'brand', brand: 'ace' };
}

/** Every machine's page, FORMA first. */
export const PRODUCT_ROUTES = [...ALL_FORMA.map(formaRoute), ...ALL_TRACTORS.map((m) => tractorRoute(m.id))] as readonly Extract<Route, { page: 'product' }>[];
/** The spare parts of every machine. */
export const PARTS_ROUTES: readonly Route[] = [{ page: 'parts' }, ...PRODUCT_ROUTES.map((r): Route => ({ page: 'parts', id: r.id, model: r.model }))];

export const ALL_ROUTES: readonly Route[] = [{ page: 'home' }, ...BRAND_ORDER.map((brand): Route => ({ page: 'brand', brand })), ...PRODUCT_ROUTES, ...PARTS_ROUTES];

/** Name of the machine on a product page, as it appears in titles and enquiries. */
export function machineName(id: ProductId, model?: ModelId): string {
  const m = MACHINES[id];
  if (m.kind === 'crane') return craneOf(model).name;
  if (m.kind !== 'tractor') return m.name;
  const { name } = tractorOf(m.models, model);
  return name.startsWith('ACE') ? name : `ACE ${name}`;
}

/** The name without the brand in front, where the model has a name of its own: "DI 550 NG", "FC-21", but "ACE 6500". */
export const shortName = (id: ProductId, model?: ModelId): string => machineName(id, model).replace(/^(ACE|FORMA) (?=\D)/, '');

/** "15, 20, 25 and 30" */
const listOf = (names: readonly string[]) => `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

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
            description: `${ALL_FORMA.length} FORMA machines in interactive 3D: mobile cranes of ${listOf([...new Set(ALL_CRANES.map((m) => String(m.capacityT)))])} tonnes, the ${FETC.capacityT}-tonne truck crane, backhoe loader and soil compactor.`,
          }
        : {
            title: `ACE tractors from 26 to 98 HP in Nepal | ${COMPANY.name}`,
            description: `${ALL_TRACTORS.length} ACE tractors in interactive 3D: ${ALL_TRACTORS.map((m) => m.name).join(', ')}. Compare every published figure.`,
          };
    case 'parts': {
      if (!r.id) return { title: `Spare parts for ACE tractors and FORMA machines in Nepal | ${COMPANY.name}`, description: `Genuine spare parts with the manufacturers' part numbers and drawings. Find the part in its assembly, then ask ${COMPANY.name} for price and availability.` };
      const name = machineName(r.id, r.model);
      return {
        title: `${name} spare parts | ${COMPANY.name}`,
        description: `Spare parts of the ${name}: find each part in 3D and in the drawings, with its part number. Ask ${COMPANY.name} in Nepal for price and availability.`,
      };
    }
    case 'product': {
      const m = MACHINES[r.id];
      const name = machineName(r.id, r.model);
      const forma = m.kind === 'crane' ? craneOf(r.model) : m;
      if (forma.kind !== 'tractor') return { title: `${name}, ${forma.title} | ${COMPANY.name}`, description: `${name}: ${forma.title} in interactive 3D, with the verified specification. Sales, spare parts and service in Nepal by ${COMPANY.name}.` };
      const t = tractorOf(forma.models, r.model);
      return {
        title: `${name}, ${t.engine.powerHp} HP tractor | ${COMPANY.name}`,
        description: `${name}: ${t.highlight}. ${t.engine.powerHp} HP, ${t.engine.cylinders} cylinders. 3D tour and verified specification. Sales, spare parts and service in Nepal by ${COMPANY.name}.`,
      };
    }
  }
}

/** Landing machine of a brand's first screen. */
export const LANDING: Record<BrandId, ProductId> = { forma: 'crane', ace: 'ace50' };
export const brandName = (brand: BrandId) => BRANDS[brand].name;
