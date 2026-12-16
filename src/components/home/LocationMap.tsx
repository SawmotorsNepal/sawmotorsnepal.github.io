import { useEffect, useRef, useState } from 'react';
import { COMPANY, COORDINATES, DIRECTIONS_URL, MAP_EMBED_URL } from '../../data/company';

/**
 * Where to find the corporate office. The Google map is only requested when the visitor
 * gets near it; until then, and without a connection, the address plate stands in its place.
 */
export function LocationMap() {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setNear(true);
      },
      { rootMargin: '400px 0px' },
    );
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const copy = () => {
    navigator.clipboard
      ?.writeText(COORDINATES)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => undefined);
  };

  return (
    <div className="place">
      <div className="place__map" ref={box}>
        <p className="place__plate">
          <strong>{COMPANY.name}</strong>
          {COMPANY.corporateOffice.address}
        </p>
        {near && <iframe title={`Map: ${COMPANY.name}, ${COMPANY.corporateOffice.address}`} src={MAP_EMBED_URL} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />}
      </div>
      <div className="place__actions">
        <a className="button" href={DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
          Get directions
        </a>
        <a className="button button--line" href={COMPANY.corporateOffice.mapUrl} target="_blank" rel="noopener noreferrer">
          Open in Google Maps
        </a>
        <button className="button button--line" onClick={copy} aria-live="polite">
          {copied ? 'Copied' : 'Copy coordinates'}
        </button>
        <span className="place__coords">{COORDINATES}</span>
      </div>
    </div>
  );
}
