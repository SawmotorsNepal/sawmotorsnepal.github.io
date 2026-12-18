import type { BrandId } from './brands';
import { ALL_CRANES, FORMA_ORDER, MACHINES, type ProductId } from './machines';
import { formaRoute, machineName, tractorRoute, type Route } from './routes';
import { cylindersText, TRACTOR_ORDER, TRACTORS } from './tractors';

/**
 * Which machine belongs to which category, in one place. Everything that lists machines by
 * category reads it: the enquiry form, the search, the leaflets and the parts pages.
 */
export interface CategoryModel {
  /** Full name, as in enquiries: "FORMA FE 250", "ACE DI 450 NG". */
  name: string;
  /** What tells it apart from a similar name: capacity, or power and cylinders. */
  note: string;
  route: Route;
}
export interface Category {
  id: string;
  brand: BrandId;
  name: string;
  /** The product of the top bar. */
  product: ProductId;
  models: readonly CategoryModel[];
}

const forma = FORMA_ORDER.map((id): Category => {
  const m = MACHINES[id];
  const models = m.kind === 'crane' ? ALL_CRANES.map((c) => ({ name: c.name, note: `${c.capacityT} T`, route: formaRoute(c) })) : [{ name: m.name, note: m.kind === 'truck' ? `${m.capacityT} T` : m.type, route: { page: 'product', id } as const }];
  return { id, brand: 'forma', name: m.type, product: id, models };
});
const ace = TRACTOR_ORDER.map((id): Category => {
  const { model, models } = TRACTORS[id];
  return { id, brand: 'ace', name: `${model} tractors`, product: id, models: models.map((m) => ({ name: machineName(id, m.id), note: `${m.engine.powerHp} HP, ${cylindersText(m)}`, route: tractorRoute(m.id) })) };
});

export const CATEGORIES: readonly Category[] = [...forma, ...ace];

/** Every machine that can be asked for. */
export const ALL_MODELS: readonly CategoryModel[] = CATEGORIES.flatMap((c) => c.models);
