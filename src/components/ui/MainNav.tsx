import type { ReactNode } from 'react';
import { BRAND_ORDER, type BrandId } from '../../data/brands';
import { follow } from '../../lib/navigate';
import { Logo } from './Logo';

/**
 * The main sections of the site, in every top bar: FORMA, ACE and the spare parts. A brand tab
 * opens the landing screen of its brand, the parts tab the start page of the spare parts. The
 * section the page belongs to is lit. Where room is short the parts tab says only "Parts".
 */
export function MainNav({ current, className = 'brands', children }: { current: BrandId | 'parts' | null; className?: string; children?: ReactNode }) {
  return (
    <nav className={className} aria-label="Main">
      {BRAND_ORDER.map((brand) => (
        <a key={brand} className={`brands__tab ${brand === current ? 'is-active' : ''}`} aria-current={brand === current ? 'page' : undefined} {...follow({ page: 'brand', brand })}>
          <Logo brand={brand} />
        </a>
      ))}
      <a className={`brands__tab brands__tab--parts ${current === 'parts' ? 'is-active' : ''}`} aria-current={current === 'parts' ? 'page' : undefined} aria-label="Spare parts" {...follow({ page: 'parts' })}>
        <span className="brands__long">Spare parts</span>
        <span className="brands__short" aria-hidden="true">
          Parts
        </span>
      </a>
      {children}
    </nav>
  );
}
