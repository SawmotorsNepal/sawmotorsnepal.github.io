/**
 * Line breaks and signs for text on screen. The data files keep plain text; this runs once,
 * where a text is shown, so a figure never leaves its unit on the next line.
 *
 * No look-behind in these patterns: Safari before 16.4 cannot read it, and one such pattern
 * keeps the whole script from starting there.
 */
const NB = '\u00a0'; // no-break space
const JOIN = '\u2060'; // word joiner: no line break here

const UNITS = 'mm|cm|m|ft|kg/cm|kgf|kg|km/h|m/min|kW|kN|HP|RPM|rpm|Nm|lpm|bar|cu\\.m|m³|cm²|Hz|Ah|A|L|T|Tonnes|s|PR|nos\\.';
const FIGURE_UNIT = new RegExp(`(\\d) (?=(?:${UNITS})(?![\\w]))`, 'g');

export const tidy = (text: string): string =>
  text
    // "-7°" → "−7°": a minus is as wide as the plus it stands beside
    .replace(/(^|[\s(/])-(?=\d)/g, '$1−')
    .replace(FIGURE_UNIT, `$1${NB}`)
    .replace(/@ (?=\d)/g, `@${NB}`)
    // "14.00 × 25": a tyre size
    .replace(/(\d\.\d\d?) × (?=\d)/g, `$1${NB}×${NB}`)
    .replace(/\b(Stage|Tier|BS) (?=[IVX\d])/g, `$1${NB}`)
    // Dots and slashes stay at the end of a line, never at the start of the next one.
    .replace(/ ([·/]) /g, `${NB}$1 `)
    // "5-spool", "6-in-1", "P-codes", "FC-15": short compounds stay whole.
    .replace(/(^|[^\w-])(\w{1,3})-(?=\w)/g, `$1$2-${JOIN}`)
    .replace(/(\d-\u2060in)-(?=\d)/g, `$1-${JOIN}`);

/** A list on one line: "Fuel level · Air pressure · Oil pressure". */
export const dotted = (items: readonly string[]): string => tidy(items.join(' · '));

/** 19855 → "19,855". Not toLocaleString: its first call takes about 50 ms while the page loads. */
export const grouped = (n: number): string => {
  const [whole, fraction] = String(n).split('.');
  const digits = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return fraction ? `${digits}.${fraction}` : digits;
};

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
/** "seven": a small number in running text; `first` writes it as the first word of a sentence. */
export const countWord = (n: number, first = false): string => {
  const word = WORDS[n] ?? String(n);
  return first ? word[0].toUpperCase() + word.slice(1) : word;
};
