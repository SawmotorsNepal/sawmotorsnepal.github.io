import { CATEGORIES } from './categories';
import files from './leaflets.json';
import { pathOf, type Route } from './routes';

/**
 * The PDF leaflet of every machine, unchanged: as SAW Motors got it, or from the manufacturer's
 * website. Files, covers and sizes are written by tools/leaflets.py; the key is the last part of
 * the machine's address.
 */
export interface Leaflet {
  /** Full name of the machine. */
  name: string;
  /** Address of the PDF. */
  href: string;
  /** Name of the file once it is saved. */
  file: string;
  /** "4.9 MB" */
  size: string;
  pages: number;
  /** Where it is not in English. */
  language?: string;
  cover: { src: string; width: number; height: number };
}

const covers = import.meta.glob<string>('../assets/leaflets/*.webp', { eager: true, query: '?url', import: 'default' });
const LANGUAGE: Readonly<Record<string, string>> = { 'di-305-ng': 'Hindi', 'di-854-ng': 'Hindi' };
const pageOf = (r: Route) => pathOf(r).split('/').filter(Boolean).pop() ?? '';

const LEAFLETS = new Map(
  CATEGORIES.flatMap((c) =>
    c.models.flatMap(({ name, route }): [string, Leaflet][] => {
      const page = pageOf(route);
      const f = (files as Record<string, { bytes: number; pages: number; width: number; height: number } | undefined>)[page];
      const src = covers[`../assets/leaflets/${page}.webp`];
      if (!f || !src) return [];
      return [[page, { name, href: `/leaflets/${page}.pdf`, file: `${name.replace(/ \/ | /g, '-')}.pdf`, size: `${(f.bytes / 1e6).toFixed(1)}\u00a0MB`, pages: f.pages, language: LANGUAGE[page], cover: { src, width: f.width, height: f.height } }]];
    }),
  ),
);

export const leafletOf = (r: Route): Leaflet | undefined => LEAFLETS.get(pageOf(r));
