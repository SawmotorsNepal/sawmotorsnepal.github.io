import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import PartsApp from './components/parts/PartsApp';
import { stagePicture } from './components/ui/StagePicture';
import { COMPANY } from './data/company';
import { ALL_ROUTES, metaOf, pathOf, type Route } from './data/routes';
import { MACHINES, type MachineKind } from './data/machines';
import { READING_QUERY } from './lib/layout';
import { stateFor, useExperienceStore } from './store/useExperienceStore';

/** One finished page per address, rendered at build time by vite.prerender.ts. */
export interface Page {
  path: string;
  title: string;
  description: string;
  /** Preview picture for shared links, under public/og. */
  picture: string;
  /** Kind of the machine on stage, whose 3D code the page should fetch early. */
  machine: MachineKind;
  /** Picture that fills the stage of phones until the live machine is ready, and the screens that show it. */
  stage?: { href: string; media: string };
  /** A spare parts page: its own app (components/parts/PartsApp.tsx). */
  parts: boolean;
  html: string;
}

const slug = (path: string) => path.split('/').filter(Boolean).join('-');
const pictureOf = (r: Route) => {
  if (r.page === 'product') return `/og/${slug(pathOf(r))}.jpg`;
  if (r.page === 'parts') return r.id ? `/og/${slug(pathOf({ page: 'product', id: r.id, model: r.model }))}.jpg` : '/og/home.jpg';
  if (r.page === 'home') return '/og/home.jpg';
  return r.brand === 'ace' ? '/og/ace-ace-9000.jpg' : '/og/forma-fc-21.jpg';
};

const stageOf = (): Page['stage'] => {
  const href = stagePicture(useExperienceStore.getState());
  return href ? { href, media: READING_QUERY } : undefined;
};

/** The company in the words of schema.org, for search engines. Only what the site itself states. */
export const business = (site: string) => ({
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: COMPANY.name,
  description: COMPANY.overview,
  slogan: COMPANY.motto,
  url: `${site}/`,
  image: `${site}/og/home.jpg`,
  telephone: COMPANY.phones[0].replace(/ /g, ''),
  email: COMPANY.email,
  address: { '@type': 'PostalAddress', streetAddress: COMPANY.corporateOffice.address, addressCountry: 'NP' },
  geo: { '@type': 'GeoCoordinates', latitude: COMPANY.corporateOffice.lat, longitude: COMPANY.corporateOffice.lon },
  areaServed: COMPANY.country,
  brand: [{ '@type': 'Brand', name: 'ACE' }, { '@type': 'Brand', name: 'FORMA' }],
  sameAs: [COMPANY.facebook],
});

export const pages = (): Page[] =>
  ALL_ROUTES.map((r) => {
    const start = stateFor(r);
    // The server snapshot of the store is its first state, so that is the one to set.
    Object.assign(useExperienceStore.getInitialState(), start);
    useExperienceStore.setState(start);
    return {
      path: pathOf(r),
      ...metaOf(r),
      picture: pictureOf(r),
      machine: MACHINES[useExperienceStore.getState().activeProduct].kind,
      stage: r.page === 'home' || r.page === 'parts' ? undefined : stageOf(),
      parts: r.page === 'parts',
      html: renderToString(<StrictMode>{r.page === 'parts' ? <PartsApp route={r} /> : <App />}</StrictMode>),
    };
  });
