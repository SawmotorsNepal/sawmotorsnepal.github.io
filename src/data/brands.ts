import { BRAND, FORMA_ORDER, type ProductId } from './machines';
import { ACE_TAGLINE, ALL_TRACTORS, TRACTOR_ORDER } from './tractors';

export type BrandId = 'forma' | 'ace';

export interface BrandPage {
  id: BrandId;
  name: string;
  /** The four products of the top bar, the cards and the comparison table. */
  order: readonly ProductId[];
  /** Headline of the landing screen: boom lettering, then the second line. */
  headline: readonly [string, string];
  lede: string;
  proof: string;
}

const hp = ALL_TRACTORS.map((m) => m.engine.powerHp);

export const BRANDS: Record<BrandId, BrandPage> = {
  forma: {
    id: 'forma',
    name: BRAND.name,
    order: FORMA_ORDER,
    headline: [BRAND.craneTagline, BRAND.backhoeTagline],
    lede: 'Two articulated 4x4 cranes, a 4x4 backhoe loader and a soil compactor. Choose one, then scroll to put it to work.',
    proof: `${BRAND.certification}. Exporting to ${BRAND.exportSentence}.`,
  },
  ace: {
    id: 'ace',
    name: 'ACE',
    order: TRACTOR_ORDER,
    headline: [ACE_TAGLINE, `${ALL_TRACTORS.length} tractors, ${Math.min(...hp)} to ${Math.max(...hp)} HP`],
    lede: 'From the orchard to heavy fieldwork, with two or four driven wheels. Choose a power class, then scroll to put the tractor to work.',
    proof: 'Every figure is checked against the ACE leaflets.',
  },
};
export const BRAND_ORDER: readonly BrandId[] = ['forma', 'ace'];

export const brandOf = (id: ProductId): BrandId => (BRANDS.ace.order.includes(id) ? 'ace' : 'forma');
