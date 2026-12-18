import { WordBag, find, terms, type Searchable } from '../lib/search';
import { BRANDS } from './brands';
import { CATEGORIES, type Category } from './categories';
import { COMPANY, DIRECTIONS_URL, telHref, whatsApp } from './company';
import { leafletOf } from './leaflets';
import { craneModel, engineName, enginesOf, FBL, FETC, fmt, FSD, type CraneModelId, type FormaSpec, type ProductId } from './machines';
import type { Route } from './routes';
import { thumbOf } from './thumbs';
import { ALL_TRACTORS, DRIVE_LABEL, drivesOf, tractorModel, type TractorModelId } from './tractors';

/**
 * What the search finds. Names, figures and equipment come from the machine data; only the
 * everyday words are written here.
 */
export interface Entry extends Searchable {
  id: string;
  kind: 'machine' | 'category' | 'leaflet' | 'help';
  title: string;
  /** One line of figures or explanation. */
  sub: string;
  /** A page of this site … */
  route?: Route;
  /** … or another address: WhatsApp, telephone, PDF. */
  href?: string;
  download?: string;
  thumb?: string;
  product?: ProductId;
}

/** Other words for the same thing, as customers say or write them, also in Nepali. */
export const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  // backhoe loader
  jcb: ['backhoe'], beko: ['backhoe'], backo: ['backhoe'], becko: ['backhoe'], bacho: ['backhoe'], bako: ['backhoe'], digger: ['backhoe'], excavator: ['backhoe'], exavator: ['backhoe'], dozer: ['backhoe'], जेसीबी: ['backhoe'], ब्याकहो: ['backhoe'], ब्याको: ['backhoe'], बेको: ['backhoe'], लोडर: ['loader'], एक्साभेटर: ['backhoe'], डोजर: ['backhoe'],
  // soil compactor
  roller: ['compactor'], rollar: ['compactor'], vibrator: ['compactor'], rolling: ['compactor'], road: ['compactor'], रोलर: ['compactor'], कम्प्याक्टर: ['compactor'], रोड: ['compactor'],
  // cranes
  truckcrane: ['truck', 'crane'], lorry: ['truck'], trak: ['truck'], ट्रक: ['truck'], rotating: ['360'], rotate: ['360'], hydra: ['crane'], lifter: ['crane'], lifting: ['crane'], kren: ['crane'], cren: ['crane'], क्रेन: ['crane'], क्रेने: ['crane'], हाइड्रा: ['crane'],
  // tractors
  tractors: ['tractor'], tractar: ['tractor'], farm: ['tractor'], kheti: ['tractor'], ट्र्याक्टर: ['tractor'], ट्रयाक्टर: ['tractor'], ट्याक्टर: ['tractor'], ट्रेक्टर: ['tractor'], ट्रैक्टर: ['tractor'], खेती: ['tractor'], cranes: ['crane'], loaders: ['loader'], compactors: ['compactor'],
  // help
  price: ['contact'], cost: ['contact'], rate: ['contact'], mulya: ['contact'], bhau: ['contact'], मूल्य: ['contact'], भाउ: ['contact'], दाम: ['contact'], phone: ['contact'], mobile: ['contact', 'mobile'], call: ['contact'], whatsapp: ['contact'], फोन: ['contact'], सम्पर्क: ['contact'],
  address: ['office'], location: ['office'], map: ['office'], showroom: ['office'], where: ['office'], ठेगाना: ['office'], कार्यालय: ['office'],
  rent: ['rental'], hire: ['rental'], bhada: ['rental'], भाडा: ['rental'], भाडामा: ['rental'],
  garage: ['service'], workshop: ['service'], mechanic: ['service'], fault: ['service'], marmat: ['service'], मर्मत: ['service'], सर्भिस: ['service'], सर्विस: ['service'],
  part: ['parts'], spares: ['parts'], parts: ['part'], पार्टपुर्जा: ['parts'], पार्ट्स: ['parts'], पार्ट: ['parts'], पुर्जा: ['parts'], स्पेयर: ['parts'],
  brochure: ['leaflet'], brosur: ['leaflet'], pdf: ['leaflet'], catalogue: ['leaflet'], catalog: ['leaflet'], download: ['leaflet'], specification: ['leaflet'], specs: ['leaflet'],
  // parts, in Nepali
  फिल्टर: ['filter'], इन्जिन: ['engine'], इञ्जिन: ['engine'], क्लच: ['clutch'], ब्रेक: ['brake'], टायर: ['tyre'], tire: ['tyre'], tires: ['tyre'], tyres: ['tyre'], ब्याट्री: ['battery'], तेल: ['oil'], गियर: ['gear'], पम्प: ['pump'], पानी: ['water'], रेडियटर: ['radiator'], सिट: ['seat'], बत्ती: ['lamp'], light: ['lamp'], lights: ['lamp'], filters: ['filter'], silencer: ['exhaust'], muffler: ['silencer'], battery: ['batteries'],
};

const entry = (id: string, kind: Entry['kind'], title: string, sub: string, rest: Partial<Entry>, bag: WordBag): Entry => ({ id, kind, title, sub, ...rest, words: bag.words, measures: bag.measures, needs: bag.needs });

// ── FORMA ────────────────────────────────────────────────────────────────────

const EVERYDAY: Record<FormaSpec['kind'], string> = {
  crane: 'mobile crane pick carry hydraulic lift',
  truck: 'truck mounted crane lorry mobile crane hydraulic lift telescopic boom slewing',
  backhoe: 'backhoe loader excavator digging bucket',
  compactor: 'soil compactor roller vibratory drum',
};

function formaEntry(m: FormaSpec, c: Category, route: Route): Entry {
  const engines = enginesOf(m);
  const turns = m.kind === 'crane' && m.slewing;
  const bag = new WordBag()
    .add(10, m.name)
    .add(6, c.name, EVERYDAY[m.kind])
    .add(4, m.title, turns ? '360 slewing rotating turning' : '')
    .add(3, 'engine', ...engines.map((e) => `${engineName(e)} ${e.emission}`))
    .add(2, 'tyre', ...m.tyres.map((t) => t.size), ...m.optionalEquipment)
    .measure('hp', 8, ...engines.map((e) => e.powerHp));
  const hp = `${engines.map((e) => e.powerHp).sort((a, b) => a - b).join(' / ')}\u00a0HP`;
  const kind = c.name.replace(/s$/, '');
  if (m.kind === 'crane' || m.kind === 'truck') {
    bag.measure('t', 9, m.capacityT).add(2, ...(m.kind === 'crane' ? m.standardEquipment : m.safety));
    return entry(m.id, 'machine', fmt.name(m.name), `${kind}, ${m.capacityT}\u00a0T, ${hp}`, { route, thumb: thumbOf(route), product: c.product }, bag);
  }
  const weights = m.kind === 'compactor' ? Object.values(m.models).map((v) => v.drums.std.operatingWeightKg / 1000) : [];
  bag.measure('t', 6, ...weights);
  const weight = m.kind === 'compactor' ? `${weights.join(' / ')}\u00a0T` : fmt.kg(m.operatingWeightKg);
  return entry(m.id, 'machine', fmt.name(m.name), `${kind}, ${weight}, ${hp}`, { route, thumb: thumbOf(route), product: m.id }, bag);
}

// ── ACE ──────────────────────────────────────────────────────────────────────

function tractorEntry(id: TractorModelId, name: string, c: Category, route: Route): Entry {
  const t = tractorModel(id);
  const drives = drivesOf(t);
  const bag = new WordBag()
    .add(10, name)
    .add(6, 'tractor')
    .add(4, ...drives, t.look.station === 'cabin' ? 'cabin cab ac' : t.look.station)
    .add(3, t.highlight, ...(t.suitableFor ?? []), 'engine', `${t.engine.make} ${t.engine.model}`)
    .add(2, 'tyre', ...drives.flatMap((d) => [t.drives[d]!.tyres.front, t.drives[d]!.tyres.rear]), ...(t.features ?? []), t.clutch, 'pto lift plough rotavator trolley field')
    .measure('hp', 9, t.engine.powerHp)
    .measure('cylinder', 7, t.engine.cylinders);
  return entry(id, 'machine', name, `${t.engine.powerHp}\u00a0HP tractor, ${t.engine.cylinders} cylinders, ${drives.map((d) => DRIVE_LABEL[d]).join(' or ')}`, { route, thumb: thumbOf(route), product: c.product }, bag);
}

const forma = (id: string | undefined, product: ProductId): FormaSpec => (product === 'crane' ? craneModel(id as CraneModelId) : product === 'fetc' ? FETC : product === 'fbl' ? FBL : FSD);

const MACHINE_ENTRIES: readonly Entry[] = CATEGORIES.flatMap((c) =>
  c.models.map(({ name, route }) => {
    const model = route.page === 'product' ? route.model : undefined;
    return c.brand === 'ace' ? tractorEntry(model as TractorModelId, name, c, route) : formaEntry(forma(model, c.product), c, route);
  }),
);

const CATEGORY_ENTRIES: readonly Entry[] = CATEGORIES.filter((c) => c.models.length > 1).map((c) => {
  const route: Route = { page: 'product', id: c.product };
  const bag = new WordBag().add(8, c.name, c.brand === 'ace' ? '' : 'crane').add(5, c.brand === 'ace' ? 'tractor' : '');
  return entry(`category-${c.id}`, 'category', `${BRANDS[c.brand].name} ${c.name.replace(/^Mobile/, 'mobile')}`, c.models.map((m) => m.name.replace(/^(FORMA|ACE) (?=[A-Z]{2})/, '')).join(', '), { route, thumb: thumbOf(c.models[c.models.length - 1].route), product: c.product }, bag);
});
const BRAND_ENTRIES: readonly Entry[] = (['forma', 'ace'] as const).map((brand) =>
  entry(`brand-${brand}`, 'category', brand === 'ace' ? 'All ACE tractors' : 'All FORMA machines', BRANDS[brand].headline[1], { route: { page: 'brand', brand }, thumb: thumbOf(CATEGORIES.find((c) => c.brand === brand)!.models.at(-1)!.route) }, new WordBag().add(11, BRANDS[brand].name).add(brand === 'ace' ? 9 : 2, brand === 'ace' ? 'tractor' : 'machine equipment')),
);

const LEAFLET_ENTRIES: readonly Entry[] = CATEGORIES.flatMap((c) =>
  c.models.flatMap(({ name, route }) => {
    const l = leafletOf(route);
    if (!l) return [];
    const bag = new WordBag().add(10, name).add(8, 'leaflet').add(5, c.name, c.brand === 'ace' ? 'tractor' : '');
    bag.needs = ['leaflet'];
    return entry(`leaflet-${l.file}`, 'leaflet', `${fmt.name(name)} leaflet`, `PDF${l.language ? ` in ${l.language}` : ''}, ${l.pages} pages, ${l.size}`, { href: l.href, download: l.file, thumb: thumbOf(route) }, bag);
  }),
);

const HELP_ENTRIES: readonly Entry[] = [
  ...COMPANY.phones.map((phone, i) => entry(`phone-${i}`, 'help', phone, 'Call SAW Motors for prices and availability', { href: telHref(phone) }, new WordBag().add(9 - i, 'contact phone price'))),
  entry('office', 'help', COMPANY.corporateOffice.address, 'Corporate office, get directions', { href: DIRECTIONS_URL }, new WordBag().add(9, 'office contact').add(5, COMPANY.corporateOffice.address)),
  ...COMPANY.services.map((s) =>
    // Spare parts have pages of their own: by machine, area and drawing.
    s.id === 'parts'
      ? entry('service-parts', 'help', s.name, 'Find your part by machine and where it sits, or ask us', { route: { page: 'parts' } }, new WordBag().add(7, s.name, s.need))
      : entry(`service-${s.id}`, 'help', s.name, s.ask, { href: whatsApp(`Hello ${COMPANY.name},\nEnquiry: ${s.need}`) }, new WordBag().add(7, s.name, s.need)),
  ),
];

export const ENTRIES: readonly Entry[] = [...MACHINE_ENTRIES, ...CATEGORY_ENTRIES, ...BRAND_ENTRIES, ...LEAFLET_ENTRIES, ...HELP_ENTRIES];
export const queryTerms = (query: string) => terms(query, SYNONYMS);
export const search = (query: string) => find(ENTRIES, queryTerms(query));

/**
 * Machines to look at beside a hit: the others of its category, then the nearest in power or
 * capacity of the same brand.
 */
export function related(hits: readonly Entry[], count = 4): Entry[] {
  const shown = new Set(hits.map((h) => h.id));
  const first = hits.find((h) => h.kind === 'machine');
  if (!first) return [];
  const figure = (e: Entry) => e.measures[0]?.value ?? 0;
  const tractor = ALL_TRACTORS.some((t) => t.id === first.id);
  return MACHINE_ENTRIES.filter((e) => !shown.has(e.id) && ALL_TRACTORS.some((t) => t.id === e.id) === tractor)
    .sort((a, b) => Number(b.product === first.product) - Number(a.product === first.product) || Math.abs(figure(a) - figure(first)) - Math.abs(figure(b) - figure(first)))
    .slice(0, count);
}
