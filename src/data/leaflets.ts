import { CATEGORIES } from './categories';
import files from './leaflets.json';
import { pathOf, type Route } from './routes';

/**
 * The leaflet of every machine, as SAW Motors got it or from the manufacturer's website. It is
 * shown on the site to be read, page by page, and not given away as a file: pictures of its
 * pages, its cover and their sizes are written by tools/leaflets.py, which keeps the PDF on the
 * office PC. The key is the last part of the machine's address.
 */
export interface Leaflet {
  /** Full name of the machine. */
  name: string;
  pages: number;
  /** Where it is not in English. */
  language?: string;
  cover: { src: string; width: number; height: number };
  /** The pages, in order. */
  sheets: readonly { src: string; width: number; height: number }[];
  /** Address of the machine's page that opens the leaflet. */
  href: string;
}

interface Notes {
  pages: number;
  width: number;
  height: number;
  sheets: number[][];
}

const covers = import.meta.glob<string>('../assets/leaflets/*.webp', { eager: true, query: '?url', import: 'default' });
const LANGUAGE: Readonly<Record<string, string>> = { 'di-305-ng': 'Hindi', 'di-854-ng': 'Hindi' };
const pageOf = (r: Route) => pathOf(r).split('/').filter(Boolean).pop() ?? '';

/** The part of an address that opens the leaflet of the machine on that page. */
export const LEAFLET_HASH = '#leaflet';

const LEAFLETS = new Map(
  CATEGORIES.flatMap((c) =>
    c.models.flatMap(({ name, route }): [string, Leaflet][] => {
      const page = pageOf(route);
      const f = (files as Record<string, Notes | undefined>)[page];
      const src = covers[`../assets/leaflets/${page}.webp`];
      if (!f || !src) return [];
      return [
        [
          page,
          {
            name,
            pages: f.pages,
            language: LANGUAGE[page],
            cover: { src, width: f.width, height: f.height },
            sheets: f.sheets.map(([width, height], i) => ({ src: `/leaflets/${page}/${i + 1}.webp`, width, height })),
            href: `${pathOf(route)}${LEAFLET_HASH}`,
          },
        ],
      ];
    }),
  ),
);

export const leafletOf = (r: Route): Leaflet | undefined => LEAFLETS.get(pageOf(r));
