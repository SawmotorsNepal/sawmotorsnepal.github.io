import { ALL_CRANES, BRAND, FETC, FORMA_ORDER, type ProductId } from './machines';
import { countWord } from '../lib/text';
import { ACE_TAGLINE, ALL_TRACTORS, TRACTOR_ORDER } from './tractors';

export type BrandId = 'forma' | 'ace';

export interface BrandPage {
  id: BrandId;
  name: string;
  /** The categories of the top bar and the cards, each with one or more models. */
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
    lede: `${countWord(ALL_CRANES.length, true)} articulated 4x4 cranes, an ${FETC.capacityT}-tonne truck crane, a 4x4 backhoe loader and a soil compactor. Choose one, then scroll to put it to work.`,
    proof: `${BRAND.certification}. Exporting to ${BRAND.exportSentence}.`,
  },
  ace: {
    id: 'ace',
    name: 'ACE',
    order: TRACTOR_ORDER,
    headline: [ACE_TAGLINE, `${ALL_TRACTORS.length} tractors, ${Math.round(Math.min(...hp))} to ${Math.max(...hp)} HP`],
    lede: 'From the orchard to heavy fieldwork, with two or four driven wheels. Choose a power class, then scroll to put the tractor to work.',
    proof: 'Every figure is checked against the ACE leaflets.',
  },
};
export const BRAND_ORDER: readonly BrandId[] = ['forma', 'ace'];

export const brandOf = (id: ProductId): BrandId => (BRANDS.ace.order.includes(id) ? 'ace' : 'forma');
