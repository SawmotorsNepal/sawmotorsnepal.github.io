/// <reference types="vite/client" />

interface Window {
  /** Set by the inline script in index.html, read by App.tsx. */
  earlyClick?: EventListenerObject & { button: HTMLButtonElement | null };
}
