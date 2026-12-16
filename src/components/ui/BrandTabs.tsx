import { BRAND_ORDER } from '../../data/brands';
import { follow, useBrand } from '../../lib/navigate';
import { Logo } from './Logo';

/** FORMA | ACE. A tab opens the landing screen of its brand. */
export function BrandTabs() {
  const active = useBrand();
  return (
    <nav className="brands" aria-label="Brands">
      {BRAND_ORDER.map((brand) => (
        <a key={brand} className={`brands__tab ${brand === active ? 'is-active' : ''}`} aria-current={brand === active ? 'page' : undefined} {...follow({ page: 'brand', brand })}>
          <Logo brand={brand} />
        </a>
      ))}
    </nav>
  );
}
