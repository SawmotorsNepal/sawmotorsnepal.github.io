/// <reference types="vite/client" />

interface Window {
  /** Set by the inline script in index.html, read by App.tsx. */
  earlyClick?: EventListenerObject & { button: HTMLButtonElement | null };
  /** The loading screen (src/loader/loader.js), while it is up: the app reports that it has started. */
  sawLoader?: { done: (step: 'app') => void };
}
