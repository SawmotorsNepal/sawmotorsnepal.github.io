import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import { ALL_ROUTES, metaOf, pathOf, type Route } from './data/routes';
import { MACHINES } from './data/machines';
import { stateFor, useExperienceStore } from './store/useExperienceStore';

/** One finished page per address, rendered at build time by vite.prerender.ts. */
export interface Page {
  path: string;
  title: string;
  description: string;
  /** Preview picture for shared links, under public/og. */
  picture: string;
  /** Kind of the machine on stage, whose 3D code the page should fetch early. */
  machine: 'crane' | 'backhoe' | 'compactor' | 'tractor';
  html: string;
}

const slug = (path: string) => path.split('/').filter(Boolean).join('-');
const pictureOf = (r: Route) => {
  if (r.page === 'product') return `/og/${slug(pathOf(r))}.jpg`;
  if (r.page === 'home') return '/og/home.jpg';
  return r.brand === 'ace' ? '/og/ace-ace-9000.jpg' : '/og/forma-fc-21.jpg';
};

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
      html: renderToString(
        <StrictMode>
          <App />
        </StrictMode>,
      ),
    };
  });
