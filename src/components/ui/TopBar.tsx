import { useRef } from 'react';
import { askAbout, COMPANY } from '../../data/company';
import { follow, useBrand, useMachineName } from '../../lib/navigate';
import { CHAPTER_COUNT, transient, useExperienceStore } from '../../store/useExperienceStore';
import { WhatsAppIcon } from './icons';
import { MainNav } from './MainNav';
import { ProductSwitcher } from './ProductSwitcher';
import { SawLogo } from './SawLogo';
import { SearchButton } from './Search';
import { useTicker } from './useTicker';

export function TopBar() {
  const chapter = useExperienceStore((s) => s.activeChapter);
  const machine = useMachineName();
  const brand = useBrand();
  const ref = useRef<HTMLElement>(null);
  // Solid bar once Chapter 6's document content scrolls underneath it.
  useTicker(() => ref.current?.classList.toggle('is-solid', transient.cf > 4.72));
  return (
    <header className="topbar" ref={ref}>
      <div className="topbar__brand">
        <a className="saw-plate" aria-label={`${COMPANY.name} front page`} {...follow({ page: 'home' })}>
          <SawLogo />
        </a>
        <MainNav current={brand} />
      </div>
      <ProductSwitcher />
      <div className="topbar__meta">
        <SearchButton look="bar" />
        <a className="ask" href={askAbout(machine)} target="_blank" rel="noopener noreferrer" aria-label={`Ask for the price of the ${machine} on WhatsApp`}>
          <WhatsAppIcon />
          <span className="ask__long">Ask for a price</span>
          <span className="ask__short" aria-hidden="true">
            Price
          </span>
        </a>
        <span className="topbar__chapter" aria-live="polite">
          {chapter}
          <span>/ {CHAPTER_COUNT}</span>
        </span>
      </div>
    </header>
  );
}
