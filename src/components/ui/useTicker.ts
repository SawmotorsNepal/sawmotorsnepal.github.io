import { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Run a DOM-updating callback on GSAP's shared rAF ticker. Used for everything
 * that must follow scroll / telemetry at frame rate (overlay fades, HUD numbers,
 * load-chart highlight) WITHOUT React re-renders.
 */
export function useTicker(cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    const fn = () => ref.current();
    gsap.ticker.add(fn);
    return () => gsap.ticker.remove(fn);
  }, []);
}

/** Write text only when it changed (avoids layout work on identical frames). */
export function setText(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text;
}
