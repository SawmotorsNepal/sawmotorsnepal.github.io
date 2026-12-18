import { useEffect, useRef } from 'react';
import { BRANDS, type BrandId } from '../../data/brands';
import { CHAPTER_KICKERS } from '../../data/chapters';
import { askAbout, COMPANY } from '../../data/company';
import { ALL_FORMA, BRAND } from '../../data/machines';
import { ALL_TRACTORS } from '../../data/tractors';
import { layOut, whenIdle } from '../../lib/idle';
import { follow, useBrand, useMachineName, useModelName } from '../../lib/navigate';
import { countWord } from '../../lib/text';
import { useExperienceStore } from '../../store/useExperienceStore';
import { chapterId } from '../scroll/ScrollController';
import { ContactDetails } from './Contact';
import { ExportMap } from './ExportMap';
import { Arrow, WhatsAppIcon } from './icons';
import { LeafletSection } from './Leaflet';
import { Logo } from './Logo';
import { SawLogo } from './SawLogo';
import { SpecComparison } from './SpecComparison';
import { TractorRange } from './TractorRange';

const HQ = BRAND.headquarters;

/** Chapter 6 is ordinary page content in every layout: it rises over the stage and covers it. */
export function ChapterSix() {
  const brand = useBrand();
  const product = useExperienceStore((s) => s.activeProduct);
  const last = useRef<HTMLElement>(null);
  // Another tractor class brings a new table, so this runs for every machine.
  useEffect(() => whenIdle([...(last.current?.querySelectorAll<HTMLElement>('.compare, .map, .footer') ?? [])].map((el) => () => layOut(el))), [brand, product]);
  return (
    <section id={chapterId(6)} className="chapter-six" ref={last} data-chapter={6} aria-labelledby="ch6-title">
      {brand === 'forma' ? <FormaSheet key="forma" /> : <AceSheet key="ace" />}
      <LeafletSection />
      <Dealer />
      <Footer brand={brand} />
    </section>
  );
}

function FormaSheet() {
  const model = useModelName();
  const product = useExperienceStore((s) => s.activeProduct);
  return (
    <>
      <div className="sheet sheet--forma band on-powder">
        <div className="band__inner">
          <header className="sheet__head">
            <p className="kicker">
              <span className="kicker__no">Chapter 6</span>
              {CHAPTER_KICKERS[6]}
            </p>
            <h2 id="ch6-title" className="sheet__title t-display">
              {countWord(ALL_FORMA.length, true)} machines, side by side
            </h2>
            <p className="sheet__lede">
              Every figure of a category side by side, or all machines at a glance. Every figure is checked against the FORMA leaflets. Your machine, the <span className="nowrap">{model}</span>, is highlighted.<span className="sheet__dash"> A dash means there is no published figure.</span>
            </p>
          </header>
          {/* The filter starts with the category on stage. */}
          <SpecComparison key={product} />
        </div>
      </div>
      <div className="footprint band on-orange">
        <div className="band__inner">
          <h3 className="footprint__title t-display">Exported across five regions</h3>
          <p className="footprint__lede">
            {BRAND.certification}. Exporting globally across {BRAND.exportSentence}. Select a region to see its routes and the countries in the {BRAND.name} network.
          </p>
          <ExportMap />
        </div>
      </div>
    </>
  );
}

function AceSheet() {
  const model = useModelName();
  const product = useExperienceStore((s) => s.activeProduct);
  return (
    <div className="sheet band on-powder">
      <div className="band__inner">
        <header className="sheet__head">
          <p className="kicker">
            <span className="kicker__no">Chapter 6</span>
            The Range, Side by Side
          </p>
          <h2 id="ch6-title" className="sheet__title t-display">
            {countWord(ALL_TRACTORS.length, true)} tractors, one scale
          </h2>
          <p className="sheet__lede">
            Filter by power and drive, then compare. Every figure is checked against the ACE leaflets. Your tractor, the <span className="nowrap">{model}</span>, is highlighted.<span className="sheet__dash"> A dash means there is no published figure.</span>
          </p>
        </header>
        {/* The filters start with the class on stage. */}
        <TractorRange key={product} />
      </div>
    </div>
  );
}

/** Who to ask, on the company's own ground. The WhatsApp message already names the machine. */
function Dealer() {
  const machine = useMachineName();
  return (
    <div className="dealer band on-saw">
      <div className="band__inner">
        <div className="dealer__head">
          <SawLogo className="dealer__logo" />
          <div>
            <h3 className="dealer__title t-display">Ask us about the {machine}</h3>
            <p className="dealer__lede">{COMPANY.overview}</p>
            <a className="button" href={askAbout(machine)} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon />
              Price and availability
            </a>
          </div>
        </div>
        <ContactDetails message={`Hello ${COMPANY.name},\nI have a question about the ${machine}.`} />
      </div>
    </div>
  );
}

function Footer({ brand }: { brand: BrandId }) {
  const other: BrandId = brand === 'forma' ? 'ace' : 'forma';
  return (
    <footer className="footer band">
      <div className="band__inner">
        <Logo brand={brand} className="footer__logo" />
        <ul className="footer__lines">
          {brand === 'forma' ? (
            <>
              <li>{BRAND.craneTagline}</li>
              <li>{BRAND.backhoeTagline}</li>
              <li>{BRAND.compactorTagline}</li>
              <li>{BRAND.promise}</li>
              <li>{BRAND.certification}</li>
            </>
          ) : (
            <li>{BRANDS.ace.headline[0]}</li>
          )}
        </ul>
        <div className="footer__next">
          <a {...follow({ page: 'brand', brand: other })}>
            {other === 'ace' ? 'ACE tractors' : 'FORMA equipment'} <Arrow />
          </a>
          <a {...follow({ page: 'home' })}>
            {COMPANY.name} <Arrow />
          </a>
        </div>
        <div className="footer__legal">
          {brand === 'forma' && (
            <address>
              Manufacturer, {HQ.title}: {HQ.address}. Ph. <a href={`tel:${HQ.phone.replace(/[\s-]/g, '')}`}>{HQ.phone}</a>, <a href={`mailto:${HQ.email}`}>{HQ.email}</a>
            </address>
          )}
          <p>
            {COMPANY.parentLine} {COMPANY.ownership}
          </p>
        </div>
      </div>
    </footer>
  );
}
