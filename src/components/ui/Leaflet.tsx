import type { CSSProperties } from 'react';
import { leafletOf } from '../../data/leaflets';
import { follow } from '../../lib/navigate';
import { tidy } from '../../lib/text';
import { modelOnStage, useExperienceStore } from '../../store/useExperienceStore';
import { Arrow, DownloadIcon, WhatsAppIcon } from './icons';

const useRoute = () => {
  const id = useExperienceStore((s) => s.activeProduct);
  const model = useExperienceStore(modelOnStage);
  return { page: 'product', id, model } as const;
};

/** Small link in Chapter 1. */
export function LeafletLink() {
  const leaflet = leafletOf(useRoute());
  if (!leaflet) return null;
  return (
    <a className="leaflet-link" href={leaflet.href} download={leaflet.file}>
      <DownloadIcon />
      Leaflet <span>PDF, {leaflet.size}</span>
    </a>
  );
}

/** The leaflet of the machine on stage: cover, download, and a way to pass it on. */
export function LeafletSection() {
  const route = useRoute();
  const leaflet = leafletOf(route);
  if (!leaflet) return null;
  const { name, href, file, size, pages, language, cover } = leaflet;
  const share = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${name}, leaflet (PDF, ${size}): ${new URL(href, location.href)}`)}`, '_blank', 'noopener');
  return (
    <section className="leaflet band" aria-labelledby="leaflet-title">
      <div className="band__inner">
        <a className="leaflet__cover" href={href} target="_blank" rel="noopener" tabIndex={-1} aria-hidden="true">
          <img key={cover.src} src={cover.src} width={cover.width} height={cover.height} style={{ '--ratio': cover.width / cover.height } as CSSProperties} alt="" loading="lazy" decoding="async" />
        </a>
        <div className="leaflet__text">
          <h3 id="leaflet-title" className="leaflet__title t-display">
            {tidy(name)} leaflet
          </h3>
          <p className="leaflet__lede">
            The original leaflet of the manufacturer with photos and all figures. PDF{language ? ` in ${language}` : ''}, {pages} pages, {size}.
          </p>
          <div className="leaflet__actions">
            <a className="button" href={href} download={file}>
              <DownloadIcon />
              Download PDF
            </a>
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
