import { useEffect, useMemo, useState } from 'react';
import { ASSEMBLIES } from '../../data/parts/catalogue';
import { namesMachine, readTab, SHEET_LINKS, type Problem, type SheetRow } from '../../data/parts/sheet';

/** Every part number of the catalogues on the site. */
const KNOWN = new Set(ASSEMBLIES.flatMap((a) => a.rows.map((r) => r.number)));

/** Prices and stock of SAW Motors' price list, by part number, and the parts it adds. */
export interface Prices {
  of: (number: string) => SheetRow | undefined;
  /** A catalogue part that SAW Motors took off the website (x in Hide). */
  hidden: (number: string) => boolean;
  /** Parts that SAW Motors added for a machine and area (the sheet names the area as the site does, or by its id). */
  added: (machine: string, area: { id: string; name: string }) => SheetRow[];
  problems: readonly Problem[];
  /** When the list was read: live, saved in this browser, or not at all. */
  source: 'live' | 'saved' | 'none';
  /** Rows read, per tab. */
  count: Readonly<Record<'ace' | 'forma', number>>;
  /** When it was read, in milliseconds since 1970; 0 = never. */
  at: number;
}

const KEY = 'saw-price-list';
interface Saved {
  at: number;
  rows: SheetRow[];
  problems: Problem[];
}

let pending: Promise<Saved> | null = null;
/** Both tabs, once per page. */
function fetchAll(): Promise<Saved> {
  pending ??= Promise.all(
    (['ace', 'forma'] as const).map(async (brand) => {
      const link = SHEET_LINKS[brand];
      if (!link) return { rows: [], problems: [] };
      const r = await fetch(link, { cache: 'no-store' });
      if (!r.ok) throw new Error(`price list: ${r.status}`);
      return readTab(brand, await r.text());
    }),
  ).then((tabs) => {
    const saved: Saved = { at: Date.now(), rows: tabs.flatMap((t) => t.rows), problems: tabs.flatMap((t) => t.problems) };
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // no room: the next visit reads it again
    }
    return saved;
  });
  return pending;
}

function savedList(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

export function usePrices(): Prices {
  const [state, setState] = useState<{ saved: Saved | null; source: Prices['source'] }>({ saved: null, source: 'none' });
  useEffect(() => {
    if (!SHEET_LINKS.ace && !SHEET_LINKS.forma) return;
    let alive = true;
    const old = savedList();
    if (old) setState({ saved: old, source: 'saved' });
    fetchAll().then(
      (saved) => alive && setState({ saved, source: 'live' }),
      () => undefined, // Google not reachable: the saved list stays
    );
    return () => {
      alive = false;
    };
  }, []);
  return useMemo(() => {
    const rows = state.saved?.rows ?? [];
    const byNumber = new Map<string, SheetRow>();
    for (const r of rows) if (r.catalogue && !r.hide) byNumber.set(r.catalogue, r);
    const hidden = new Set(rows.filter((r) => r.catalogue && r.hide).map((r) => r.catalogue));
    // Rows of the catalogue already stand in its drawings; the others are parts of SAW Motors' own.
    const byCatalogue = new Set(rows.filter((r) => r.catalogue && KNOWN.has(r.catalogue)).map((r) => r.catalogue));
    return {
      of: (number) => byNumber.get(number.replace(/\s/g, '')),
      hidden: (number) => hidden.has(number.replace(/\s/g, '')),
      added: (machine, area) => {
        const same = (text: string) => [area.id, area.name].some((a) => a.toLowerCase() === text.trim().toLowerCase());
        return rows.filter((r) => !r.hide && !!r.area && same(r.area) && namesMachine(r.machines, [machine]) && !byCatalogue.has(r.catalogue));
      },
      problems: state.saved?.problems ?? [],
      source: state.source,
      count: { ace: rows.filter((r) => r.brand === 'ace').length, forma: rows.filter((r) => r.brand === 'forma').length },
      at: state.saved?.at ?? 0,
    };
  }, [state]);
}
