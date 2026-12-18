import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { create } from 'zustand';
import { LEAFLET_HASH, leafletOf, type Leaflet } from '../../data/leaflets';
import { follow } from '../../lib/navigate';
import { tidy } from '../../lib/text';
import { modelOnStage, useExperienceStore } from '../../store/useExperienceStore';
import { Arrow, LeafletIcon, WhatsAppIcon } from './icons';

/**
 * The manufacturer's leaflet of the machine on stage, read on the site, page by page: there is no
 * file to download. The pages are pictures (tools/leaflets.py) in a viewer that, like the
 * drawings, offers no menu to save or copy them (lib/protect.ts).
 */

const useRoute = () => {
  const id = useExperienceStore((s) => s.activeProduct);
  const model = useExperienceStore(modelOnStage);
  return { page: 'product', id, model } as const;
};

const useViewer = create<{ open: Leaflet | null }>(() => ({ open: null }));
const openLeaflet = (leaflet: Leaflet) => useViewer.setState({ open: leaflet });

const facts = ({ pages, language }: Leaflet) => `${pages} pages${language ? ` in ${language}` : ''}`;

/** Small link in Chapter 1. */
export function LeafletLink() {
  const leaflet = leafletOf(useRoute());
  if (!leaflet) return null;
  return (
    <button type="button" className="leaflet-link" onClick={() => openLeaflet(leaflet)}>
      <LeafletIcon />
      Leaflet <span>{facts(leaflet)}</span>
    </button>
  );
}

/** The leaflet of the machine on stage: its cover, the viewer, and a way to pass it on. */
export function LeafletSection() {
  const route = useRoute();
  const leaflet = leafletOf(route);
  if (!leaflet) return null;
  const { name, cover } = leaflet;
  const share = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${name}, leaflet: ${new URL(leaflet.href, location.href)}`)}`, '_blank', 'noopener');
  return (
    <section className="leaflet band" aria-labelledby="leaflet-title">
      <div className="band__inner">
        <button type="button" className="leaflet__cover" onClick={() => openLeaflet(leaflet)} tabIndex={-1} aria-hidden="true">
          <img key={cover.src} src={cover.src} width={cover.width} height={cover.height} style={{ '--ratio': cover.width / cover.height } as CSSProperties} alt="" loading="lazy" decoding="async" draggable={false} />
        </button>
        <div className="leaflet__text">
          <h3 id="leaflet-title" className="leaflet__title t-display">
            {tidy(name)} leaflet
          </h3>
          <p className="leaflet__lede">The original leaflet of the manufacturer with photos and all figures, {facts(leaflet)}. It opens here, to be read page by page.</p>
          <div className="leaflet__actions">
            <button type="button" className="button" onClick={() => openLeaflet(leaflet)}>
              <LeafletIcon />
              Read the leaflet
            </button>
            <button type="button" className="button button--line" onClick={share}>
              <WhatsAppIcon />
              Send by WhatsApp
            </button>
          </div>
          <p className="leaflet__parts">
            <a {...follow({ page: 'parts', id: route.id, model: route.model })}>
              Spare parts for the {tidy(name)} <Arrow />
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * The leaflet open over the page. An address ending in #leaflet (from the search, or a link sent
 * by WhatsApp) opens the leaflet of the machine on that page.
 */
export function LeafletViewer() {
  const open = useViewer((s) => s.open);
  const { id, model } = useRoute();
  useEffect(() => {
    const check = () => {
      if (location.hash !== LEAFLET_HASH) return;
      const leaflet = leafletOf({ page: 'product', id, model });
      if (leaflet) openLeaflet(leaflet);
    };
    check();
    addEventListener('hashchange', check);
    return () => removeEventListener('hashchange', check);
  }, [id, model]);
  const close = useCallback(() => {
    useViewer.setState({ open: null });
    if (location.hash === LEAFLET_HASH) history.replaceState(history.state, '', location.pathname + location.search);
  }, []);
  return open ? <Viewer leaflet={open} onClose={close} /> : null;
}

const ZOOMS = [1, 1.35, 1.8, 2.4] as const;

function Viewer({ leaflet, onClose }: { leaflet: Leaflet; onClose: () => void }) {
  const [zoom, setZoom] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(ZOOMS.length - 1, z + 1));
      else if (e.key === '-') setZoom((z) => Math.max(0, z - 1));
      else if (e.key === 'Tab' && box.current) {
        // Focus stays in the viewer while it is open.
        const stops = [...box.current.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
        const i = stops.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? stops.length - 1 : i - 1) : i === stops.length - 1 ? 0 : i + 1;
        e.preventDefault();
        stops[next]?.focus();
      }
    };
    // The bar does not scroll the page under the viewer; the pages scroll in their own box.
    const still = (e: Event) => e.preventDefault();
    const top = bar.current;
    addEventListener('keydown', key);
    top?.addEventListener('wheel', still, { passive: false });
    top?.addEventListener('touchmove', still, { passive: false });
    document.documentElement.dataset.viewer = '';
    return () => {
      removeEventListener('keydown', key);
      top?.removeEventListener('wheel', still);
      top?.removeEventListener('touchmove', still);
      delete document.documentElement.dataset.viewer;
      before?.focus({ preventScroll: true });
    };
  }, [onClose]);

  const { name, sheets, pages } = leaflet;
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-labelledby="viewer-title" ref={box} data-protected>
      <div className="viewer__bar" ref={bar}>
        <p id="viewer-title" className="viewer__title">
          <strong>{tidy(name)} leaflet</strong>
          <span>{facts(leaflet)}</span>
        </p>
        <div className="viewer__tools">
          <button type="button" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="viewer__close" onClick={onClose} ref={closeButton}>
            ✕ <span>Close</span>
          </button>
        </div>
      </div>
      <div className="viewer__pages" tabIndex={0} aria-label={`${pages} pages`} style={{ '--zoom': ZOOMS[zoom] } as CSSProperties}>
        <div className="viewer__flow">
          {sheets.map((s, i) => (
            <figure key={s.src} className="viewer__sheet" style={{ '--ratio': s.width / s.height } as CSSProperties}>
              <img src={s.src} width={s.width} height={s.height} alt={`Page ${i + 1} of ${pages}`} loading={i < 2 ? 'eager' : 'lazy'} decoding="async" draggable={false} />
              <figcaption>
                {i + 1} / {pages}
              </figcaption>
            </figure>
          ))}
          <p className="viewer__mark">The manufacturer’s leaflet, shown by SAW Motors to be read here.</p>
        </div>
      </div>
    </div>
  );
}
