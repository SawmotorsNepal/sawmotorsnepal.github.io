/**
 * Word search over a small index, in the browser. It forgives spelling ("tracter"), knows other
 * words for the same thing ("JCB", "रोलर") and reads figures with their unit ("25 ton"). Numbers
 * are never guessed: 350 and 450 are one character apart, and two different tractors.
 */

export type Unit = 't' | 'hp' | 'cylinder';
export interface Measure {
  unit: Unit;
  value: number;
  weight: number;
}

/** Words of an entry with their weight, built with `WordBag`. */
export interface Searchable {
  words: ReadonlyMap<string, number>;
  measures: readonly Measure[];
  /** Only found when the query names one of these, e.g. "pdf" for the leaflets. */
  needs?: readonly string[];
}

const UNITS: Record<string, Unit> = { t: 't', ton: 't', tons: 't', tonne: 't', tonnes: 't', टन: 't', hp: 'hp', bhp: 'hp', horsepower: 'hp', एचपी: 'hp', हर्सपावर: 'hp', cylinder: 'cylinder', cylinders: 'cylinder', cyl: 'cylinder', silinder: 'cylinder', सिलिन्डर: 'cylinder' };
const IGNORED = new Set(['the', 'a', 'an', 'of', 'for', 'in', 'and', 'or', 'to', 'with', 'x', 'my', 'me', 'i', 'need', 'want', 'nepal', 'no', 'को', 'का', 'र', 'मा']);

/** "16.90" and "16.9" are one size; Nepali digits are digits. */
const number = (s: string) => String(Number(s));
const clean = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/×/g, 'x')
    // Accents go, the vowel signs of Devanagari stay
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .normalize('NFC');

/** Words and numbers of a text: "FC-15", "fc15" and "FC 15" all give "fc", "15". */
export const tokens = (text: string): string[] => (clean(text).match(/4x4|[24]wd|\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? []).map((t) => (/^\d+(\.\d+)?$/.test(t) ? number(t) : t));

const isNumber = (t: string) => /^\d/.test(t) && !/[a-z]/.test(t);

/** Collects the words of an entry; the highest weight of a word counts. */
export class WordBag implements Searchable {
  readonly words = new Map<string, number>();
  readonly measures: Measure[] = [];
  needs?: readonly string[];

  add(weight: number, ...texts: readonly (string | undefined)[]): this {
    for (const text of texts) for (const t of tokens(text ?? '')) if (!IGNORED.has(t)) this.words.set(t, Math.max(weight, this.words.get(t) ?? 0));
    return this;
  }
  measure(unit: Unit, weight: number, ...values: readonly number[]): this {
    for (const value of values) this.measures.push({ unit, value, weight });
    return this;
  }
}

/** Letters to add, drop, change or swap, up to `most`. */
export function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      next[j] = d;
      least = Math.min(least, d);
    }
    if (least > most) return most + 1;
    before = row;
    row = next;
  }
  return row[b.length];
}

/** How well a typed word fits a word of the index, 0 … 1. */
function fit(typed: string, word: string): number {
  if (typed === word) return 1;
  if (isNumber(typed) || isNumber(word)) return typed.length >= 2 && word.startsWith(typed) ? 0.5 : 0;
  if (typed.length >= 2 && word.startsWith(typed)) return 0.7 + 0.25 * (typed.length / word.length);
  const most = typed.length >= 7 ? 2 : typed.length >= 4 ? 1 : 0;
  if (!most || typed[0] !== word[0]) return 0;
  // Also while the word is still being typed: "trakt" is on its way to "tractor".
  const d = Math.min(distance(typed, word, most), word.length > typed.length ? distance(typed, word.slice(0, typed.length), most) : most + 1);
  return d > most ? 0 : 0.62 - 0.14 * (d - 1);
}

export interface Term {
  /** The typed word, then other words for the same thing. */
  any: readonly string[];
  measure?: { unit: Unit; value: number };
}

/** Reads a query: drops filler words, joins figures with their unit, adds other names. */
export function terms(query: string, synonyms: Readonly<Record<string, readonly string[]>>): Term[] {
  const list = tokens(query).filter((t) => !IGNORED.has(t));
  const out: Term[] = [];
  for (let i = 0; i < list.length; i++) {
    const unit = isNumber(list[i]) ? UNITS[list[i + 1]] : undefined;
    if (unit) {
      out.push({ any: [list[i]], measure: { unit, value: Number(list[i]) } });
      i++;
    } else if (!(UNITS[list[i]] && out.length)) out.push({ any: [list[i], ...(synonyms[list[i]] ?? [])] });
  }
  return out;
}

/** A figure with its unit: exact, or near enough to be what was meant. */
function fitMeasure(wanted: { unit: Unit; value: number }, measures: readonly Measure[]): number {
  let best = 0;
  for (const m of measures) {
    if (m.unit !== wanted.unit) continue;
    const off = Math.abs(m.value - wanted.value) / wanted.value;
    if (off <= 0.12) best = Math.max(best, m.weight * (1 - off * 5));
  }
  return best;
}

/** Entries for a query, best first. Every word has to fit; only if nothing does, some may miss. */
export function find<T extends Searchable>(list: readonly T[], query: readonly Term[]): { entry: T; score: number }[] {
  if (!query.length) return [];
  const rated = list.flatMap((entry) => {
    if (entry.needs && !query.some((q) => q.any.some((w) => entry.needs!.some((n) => fit(w, n) >= 0.7)))) return [];
    let score = 0;
    let found = 0;
    for (const term of query) {
      let best = term.measure ? fitMeasure(term.measure, entry.measures) : 0;
      if (!term.measure) {
        for (const [word, weight] of entry.words) {
          term.any.forEach((typed, k) => {
            const f = (k ? (typed === word ? 0.96 : 0) : fit(typed, word)) * weight;
            if (f > best) best = f;
          });
        }
      }
      if (best > 0) found++;
      score += best;
    }
    return found ? [{ entry, score: score * (found / query.length) ** 2, full: found === query.length }] : [];
  });
  const full = rated.filter((r) => r.full);
  return (full.length ? full : rated.filter((r) => r.score > 1.5)).sort((a, b) => b.score - a.score);
}
