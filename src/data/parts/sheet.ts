/**
 * The price list that SAW Motors keeps in Google Sheets (made from tools/parts/make_workbook.py).
 * Its two tabs are published as CSV; the parts pages read them live, and keep the last answer in
 * the browser, so a price shows even when Google cannot be reached.
 *
 * Columns: Catalogue number · New part number · Part name · Price (Rs.) · In stock · Note ·
 * Machines · Area · Hide. A row without a catalogue number, or with a number the catalogue does
 * not have, is a part added by SAW Motors.
 */

/** "File → Share → Publish to web → <tab> → CSV": paste the two links here. Empty: no price list yet. */
export const SHEET_LINKS: Readonly<Record<'ace' | 'forma', string>> = {
  ace: '',
  forma: '',
};

export interface SheetRow {
  /** Row in the sheet, for the check page. */
  line: number;
  brand: 'ace' | 'forma';
  catalogue: string;
  /** Replaces the catalogue's number on the page, where ACE or FORMA changed it. */
  newNumber: string;
  name: string;
  /** Rupees; null = ask for the price. */
  price: number | null;
  stock: 'yes' | 'no' | null;
  note: string;
  /** Machines as written, e.g. "DI 550 NG, DI 450 NG" or "all". */
  machines: string;
  area: string;
  hide: boolean;
}

export interface Problem {
  brand: 'ace' | 'forma';
  line: number;
  text: string;
}

/** CSV with quoted fields, as Google writes it. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const HEADS = ['catalogue number', 'new part number', 'part name', 'price', 'in stock', 'note', 'machines', 'area', 'hide'] as const;

/** Rows of one tab, and what could not be understood in it. */
export function readTab(brand: 'ace' | 'forma', csv: string): { rows: SheetRow[]; problems: Problem[] } {
  const table = parseCsv(csv);
  const problems: Problem[] = [];
  const head = table.findIndex((r) => r.some((c) => /catalogue number/i.test(c)));
  if (head < 0) return { rows: [], problems: [{ brand, line: 1, text: 'The heading row with "Catalogue number" is missing.' }] };
  const at = HEADS.map((h) => table[head].findIndex((c) => c.trim().toLowerCase().startsWith(h)));
  const rows: SheetRow[] = [];
  table.slice(head + 1).forEach((r, k) => {
    const line = head + k + 2;
    const get = (i: number) => (at[i] >= 0 ? (r[at[i]] ?? '').trim() : '');
    if (!r.some((c) => c.trim())) return;
    const priceText = get(3).replace(/rs\.?|npr|,|\s/gi, '');
    let price: number | null = null;
    if (priceText) {
      price = Number(priceText);
      if (!Number.isFinite(price) || price < 0) {
        problems.push({ brand, line, text: `Price "${get(3)}" is not a number.` });
        price = null;
      }
    }
    const stockText = get(4).toLowerCase();
    const stock = /^(yes|y|in stock|available|1)$/.test(stockText) ? 'yes' : /^(no|n|0|out|not)/.test(stockText) ? 'no' : null;
    if (stockText && !stock) problems.push({ brand, line, text: `In stock "${get(4)}": write yes or no.` });
    const catalogue = get(0).replace(/\s/g, '');
    const name = get(2);
    if (!catalogue && !name) {
      problems.push({ brand, line, text: 'A new part needs at least a name.' });
      return;
    }
    if (!catalogue && !get(6)) problems.push({ brand, line, text: `"${name}": say for which machines.` });
    rows.push({ line, brand, catalogue, newNumber: get(1).replace(/\s/g, ''), name, price, stock, note: get(5), machines: get(6), area: get(7), hide: /^x|yes|hide/i.test(get(8)) });
  });
  return { rows, problems };
}

/** Does a "Machines" cell name this machine? Capitals, spaces and dashes do not matter. */
export function namesMachine(cell: string, names: readonly string[]): boolean {
  const norm = (s: string) => s.toLowerCase().trim().replace(/^(ace|forma)\s+/, '').replace(/[^a-z0-9]/g, '');
  // "FBL 96 / FBL 100" is also named by either of its models.
  const wanted = names.flatMap((n) => [n, ...n.replace(/^(ACE|FORMA)\s+/i, '').split('/')]).map(norm);
  return cell
    .split(/[,;/\n]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .some((p) => /^all$/i.test(p) || wanted.includes(norm(p)));
}

/** Rupees as in Nepal: "Rs. 1,25,000". */
export function rupees(n: number): string {
  const [whole, paisa] = n.toFixed(2).split('.');
  const last = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return `Rs. ${rest ? `${rest},` : ''}${last}${paisa === '00' ? '' : `.${paisa}`}`;
}
