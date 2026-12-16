import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import './styles/theme.css';
import './styles/global.css';
import './styles/sheet.css';
import './styles/home.css';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
// The production page already contains its text (see vite.prerender.ts); the dev server's does not.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
