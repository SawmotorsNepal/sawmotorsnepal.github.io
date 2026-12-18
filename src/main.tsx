import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { parsePath, type Route } from './data/routes';
import { protectMedia } from './lib/protect';

type PartsRoute = Extract<Route, { page: 'parts' }>;
import './styles/theme.css';
import './styles/global.css';
import './styles/sheet.css';
import './styles/home.css';
import './styles/search.css';
import './styles/parts.css';

protectMedia();

const root = document.getElementById('root')!;
const mount = (app: React.ReactElement) => {
  // The production page already contains its text (see vite.prerender.ts); the dev server's does not.
  if (root.firstElementChild) hydrateRoot(root, <StrictMode>{app}</StrictMode>);
  else createRoot(root).render(<StrictMode>{app}</StrictMode>);
};
// The spare parts pages are an app of their own, loaded only there.
if (location.pathname.startsWith('/parts/')) void import('./components/parts/PartsApp').then(({ default: PartsApp }) => mount(<PartsApp route={parsePath(location.pathname) as PartsRoute} />));
else mount(<App />);
