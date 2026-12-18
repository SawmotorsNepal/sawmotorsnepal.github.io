import { distance } from '../../lib/search';
import { machineName, pathOf, PARTS_ROUTES, type Route } from '../routes';
import { ASSEMBLIES, CATALOGUE_MODELS, qtyOn, TRACTOR_AREAS, type Assembly, type CatalogueModel } from './catalogue';

/**
 * Parts in the site's search: by name ("clutch plate", "oil filter 350") or by any piece of the
 * part number ("4451112"). Loaded with the catalogue only when someone searches.
 */

export interface PartHit {
  number: string;
  name: string;
  /** The tractors that use it, by name. */
  fits: string[];
  /** Its place on the parts page of the first of them. */
  href: string;
  where: string;
}

interface Use {
  model: CatalogueModel;
  assembly: Assembly;
  no: string;
}
interface Item {
  number: string;
  digits: string;
  name: string;
  words: string[];
  uses: Use[];
}

/** Words that say nothing about the part. */
const IGNORED = new Set(['di', 'ng', 'ace', 'tractor', 'tractors', 'part', 'parts', 'spare', 'spares', 'for', 'of', 'the', 'and', 'a', 'no', 'number', 'price', 'my', 'need']);
/** Numbers that name a tractor of the catalogue. */
const MODEL_NUMBERS: Readonly<Record<string, CatalogueModel>> = { '305': 'di305', '854': 'di854', '350': 'di350', '450': 'di450', '550': 'di550', '6565': 'di6565' };

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}]+|\d+/gu) ?? [];

/** What customers call a part, the catalogue's names for it, and the area where it sits. */
const EVERYDAY: readonly [RegExp, readonly string[], string?][] = [
  [/\bclutch (plate|disc|disk|lining)s?\b/, ['clutch lining', 'friction plate', 'friction disc'], 'clutch'],
  [/\bpressure plate\b/, ['clutch cover', 'single clutch assembly', 'dual clutch set'], 'clutch'],
  [/\b(fan|engine|v) ?belts?\b/, ['belt xb'], 'electrical'],
  [/\bbrake (shoe|plate|lining)s?\b/, ['brake liner', 'brake disc'], 'brakes'],
  [/\b(diesel|fuel) filters?\b/, ['fuel filter'], 'engine'],
  [/\b(engine|mobil|mobile) (oil )?filters?\b/, ['lube oil filter', 'spin on filter'], 'engine'],
  [/\bair filters?\b/, ['element assembly', 'air cleaner'], 'cooling'],
  [/\bhydraulic (oil )?filters?\b/, ['hydraulic filter'], 'hydraulics'],
  [/\bself( motor)?\b/, ['starter motor'], 'electrical'],
  [/\bdynamo\b/, ['alternator'], 'electrical'],
  [/\bhead gasket\b/, ['cylinder head gasket'], 'engine'],
];
/** The query, and the same with the catalogue's names; the first of these names counts most. */
const variants = (query: string): { q: string; area?: string; bonus: number }[] => {
  const q = query.toLowerCase();
  return [{ q, bonus: 0 }, ...EVERYDAY.flatMap(([phrase, names, area]) => (phrase.test(q) ? names.map((n, j) => ({ q: q.replace(phrase, n), area, bonus: (names.length - j) * 3 - 4 })) : []))];
};

let items: Item[] | null = null;
function index(): Item[] {
  if (items) return items;
  const byNumber = new Map<string, Item>();
  for (const assembly of ASSEMBLIES) {
    for (const row of assembly.rows) {
      let item = byNumber.get(row.number);
      if (!item) {
        item = { number: row.number, digits: row.number.replace(/\D/g, ''), name: row.name, words: wordsOf(row.name), uses: [] };
        byNumber.set(row.number, item);
      }
      for (const model of CATALOGUE_MODELS) if (qtyOn(row, model) > 0) item.uses.push({ model, assembly, no: row.no });
    }
  }
  items = [...byNumber.values()].filter((i) => i.uses.length > 0);
  return items;
}

type PartsRoute = Extract<Route, { page: 'parts' }>;
const pageOf = (model: CatalogueModel) => PARTS_ROUTES.find((r): r is PartsRoute => r.page === 'parts' && r.model === model)!;
/** "DI 350 NG", without the brand. */
const nameOf = (model: CatalogueModel) => machineName(pageOf(model).id!, model).replace(/^ACE (?=\D)/, '');
const areaName = (id: string) => TRACTOR_AREAS.find((a) => a.id === id)?.name ?? id;

/** How well one typed word fits a word of the name: 0 = not at all. */
function fit(typed: string, words: readonly string[]): number {
  let best = 0;
  for (const w of words) {
    if (w === typed) return 3;
    if (w.startsWith(typed) && typed.length >= 2) best = Math.max(best, 2);
    else if (typed.length >= 5 && distance(typed, w.slice(0, typed.length + 1), 1) <= 1) best = Math.max(best, 1);
  }
  return best;
}

export function searchParts(query: string, most = 7): PartHit[] {
  // The words as typed, then the catalogue's names for them, a little lower.
  const best = new Map<string, { item: Item; score: number; uses: Use[] }>();
  variants(query).forEach(({ q, area, bonus }) => {
    for (const f of match(q)) {
      // An everyday name means the part in its usual place: friction plates of the clutch, not of the lift.
      const inArea = area ? f.uses.filter((u) => u.assembly.area === area) : f.uses;
      if (!inArea.length) continue;
      const score = f.score + bonus + (area ? 12 : 0);
      const had = best.get(f.item.number);
      if (!had || had.score < score) best.set(f.item.number, { ...f, uses: inArea, score });
    }
  });
  const found = [...best.values()].sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length);
  return found.slice(0, most).map(({ item, uses }) => {
    const first = uses[0];
    const page = pageOf(first.model);
    const hash = [first.assembly.area, first.assembly.id, first.no].map(encodeURIComponent).join('/');
    return {
      number: item.number,
      name: item.name,
      fits: [...new Set(uses.map((u) => nameOf(u.model)))],
      href: `${pathOf(page)}#${hash}`,
      where: `${areaName(first.assembly.area)} › ${first.assembly.name}`,
    };
  });
}

function match(query: string): { item: Item; score: number; uses: Use[] }[] {
  const typed = wordsOf(query);
  const model = typed.map((t) => MODEL_NUMBERS[t]).find(Boolean);
  const pieces = typed.filter((t) => /^\d+$/.test(t) && t.length >= 4 && !MODEL_NUMBERS[t]);
  // A part number typed with spaces or dashes: "4451 1112 1000" is one number.
  const joined = query.replace(/[\s\-./]/g, '');
  if (/^\d{6,}$/.test(joined)) pieces.splice(0, pieces.length, joined);
  const names = typed.filter((t) => !/^\d/.test(t) && !IGNORED.has(t) && t.length >= 2);
  if (!pieces.length && !names.length) return [];

  const found: { item: Item; score: number; uses: Use[] }[] = [];
  for (const item of index()) {
    const uses = model ? item.uses.filter((u) => u.model === model) : item.uses;
    if (!uses.length) continue;
    let score = 0;
    if (pieces.length) {
      if (!pieces.every((p) => item.digits.includes(p))) continue;
      score += 100 + (item.digits.startsWith(pieces[0]) ? 20 : 0) + pieces.join('').length;
    }
    let all = true;
    for (const t of names) {
      const f = fit(t, item.words);
      if (!f) {
        all = false;
        break;
      }
      score += f * 10;
    }
    if (!all) continue;
    // Shorter names fit a short query better; parts in many tractors come first.
    score -= item.words.length * 0.5;
    score += Math.min(6, new Set(uses.map((u) => u.model)).size);
    found.push({ item, score, uses });
  }
  return found;
}
