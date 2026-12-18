import { create } from 'zustand';
import type { AreaId } from '../../data/parts/areas';

/**
 * Where the visitor is on a parts page: an area of the machine, an assembly in it, a part in
 * that. Each step is an entry in the browser's history (#area/assembly/part), so Back goes one
 * layer back and every assembly has its own link.
 */
export interface Place {
  area: AreaId | null;
  assembly: string | null;
  part: string | null;
}

export interface ListItem {
  /** Part number as shown (the new one, where the price list gives one). */
  number: string;
  name: string;
  /** Machine and where the part sits, for the message. */
  machine: string;
  where: string;
  qty: number;
}

interface PartsState extends Place {
  drive: '2wd' | '4wd';
  list: ListItem[];
  /** Pieces of the 3D model pulled apart, 0 … 1. */
  apart: number;
  go: (place: Partial<Place>, replace?: boolean) => void;
  setDrive: (drive: '2wd' | '4wd') => void;
  setApart: (apart: number) => void;
  add: (item: Omit<ListItem, 'qty'>, qty?: number) => void;
  setQty: (number: string, qty: number) => void;
  clear: () => void;
}

const KEY = 'saw-parts-list';
const load = (): ListItem[] => {
  try {
    return typeof localStorage === 'undefined' ? [] : (JSON.parse(localStorage.getItem(KEY) ?? '[]') as ListItem[]);
  } catch {
    return [];
  }
};
const save = (list: ListItem[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // private window: the list lives as long as the page
  }
};

/** "#engine/cylinder-head/12" → place. */
export function readHash(hash: string): Place {
  const [area, assembly, part] = decodeURIComponent(hash.replace(/^#/, '')).split('/');
  return { area: (area || null) as AreaId | null, assembly: assembly || null, part: part || null };
}
export const hashOf = ({ area, assembly, part }: Place): string => (area ? `#${[area, assembly, part].filter((v): v is string => !!v).map((v) => encodeURIComponent(v)).join('/')}` : '');

export const useParts = create<PartsState>()((set, get) => ({
  area: null,
  assembly: null,
  part: null,
  drive: '2wd',
  list: [],
  apart: 0,
  go: (place, replace = false) => {
    const s = get();
    const next: Place = { area: s.area, assembly: s.assembly, part: s.part, ...place };
    // A new area closes its assembly and part; a new assembly its part.
    if (place.area !== undefined && place.area !== s.area && place.assembly === undefined) next.assembly = null;
    if ((place.assembly !== undefined && place.assembly !== s.assembly) || next.assembly === null) next.part = place.part ?? null;
    if (next.area === s.area && next.assembly === s.assembly && next.part === s.part) return;
    set(next);
    const url = `${location.pathname}${location.search}${hashOf(next)}`;
    if (replace) history.replaceState(history.state, '', url);
    else history.pushState(history.state, '', url);
  },
  setDrive: (drive) => set({ drive }),
  setApart: (apart) => set({ apart }),
  add: (item, qty = 1) =>
    set((s) => {
      const list = s.list.some((i) => i.number === item.number) ? s.list.map((i) => (i.number === item.number ? { ...i, qty: i.qty + qty } : i)) : [...s.list, { ...item, qty }];
      save(list);
      return { list };
    }),
  setQty: (number, qty) =>
    set((s) => {
      const list = qty > 0 ? s.list.map((i) => (i.number === number ? { ...i, qty } : i)) : s.list.filter((i) => i.number !== number);
      save(list);
      return { list };
    }),
  clear: () => {
    save([]);
    set({ list: [] });
  },
}));

/** After the page is on screen: the saved list, the place in the address, and Back. */
export function startParts(): () => void {
  useParts.setState({ list: load(), ...readHash(location.hash) });
  const onPop = () => useParts.setState(readHash(location.hash));
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}
