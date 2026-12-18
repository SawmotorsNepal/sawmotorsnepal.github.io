import { lazy, Suspense, useEffect, useState } from 'react';
import { COMPANY, whatsApp } from '../../data/company';
import { MACHINES } from '../../data/machines';
import { machineName, pathOf, PRODUCT_ROUTES, shortName, type Route } from '../../data/routes';
import { thumbOf } from '../../data/thumbs';
import { cylindersText, tractorModel, type TractorModelId } from '../../data/tractors';
import { assembliesOf, isCatalogueModel } from '../../data/parts/catalogue';
import { brandOf } from '../../data/brands';
import { follow } from '../../lib/navigate';
import { grouped } from '../../lib/text';
import { WhatsAppIcon } from '../ui/icons';
import { MainNav } from '../ui/MainNav';
import { SawLogo } from '../ui/SawLogo';
import { SearchButton, SearchDialog } from '../ui/Search';
import { startParts } from './partsState';
import { usePrices } from './usePrices';
import { SHEET_LINKS } from '../../data/parts/sheet';
import { MachineParts } from './MachineParts';

const MyList = lazy(() => import('./MyList'));

/**
 * The spare parts pages: /parts/ lists every machine, /parts/<machine>/ shows its parts. They are
 * an app of their own (main.tsx), prerendered like every page, so the part numbers are in the HTML.
 */
export default function PartsApp({ route }: { route: Extract<Route, { page: 'parts' }> }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(true);
    delete document.documentElement.dataset.start;
    window.sawLoader?.done('app');
    return startParts();
  }, []);
  const name = route.id ? machineName(route.id, route.model) : null;
  return (
    <>
      <header className="topbar topbar--parts is-solid">
        <div className="topbar__brand">
          <a className="saw-plate" aria-label={`${COMPANY.name} front page`} {...follow({ page: 'home' })}>
            <SawLogo />
          </a>
          <MainNav current="parts" />
        </div>
        <div className="topbar__meta">
          <SearchButton look="bar" />
          <a className="ask" href={whatsApp(`Hello ${COMPANY.name},\nI need a spare part${name ? ` for my ${name}` : ''}.`)} target="_blank" rel="noopener noreferrer" aria-label="Ask for a part on WhatsApp">
            <WhatsAppIcon />
            <span className="ask__long">Ask for a part</span>
            <span className="ask__short" aria-hidden="true">
              Part
            </span>
          </a>
        </div>
      </header>
      <main id="parts" className="parts">
        {route.id ? <MachineParts id={route.id} model={route.model} /> : <PartsIndex />}
      </main>
      <footer className="footer footer--parts band">
        <div className="band__inner">
          <p className="footer__owner">
            <strong>{COMPANY.name}</strong>
            Corporate office: {COMPANY.corporateOffice.address}
          </p>
          <p className="footer__legal">
            Drawings and part numbers from the parts catalogues of the manufacturers. Prices and stock from {COMPANY.name}.
          </p>
        </div>
      </footer>
      {live && (
        <Suspense>
          <MyList />
        </Suspense>
      )}
      <SearchDialog />
    </>
  );
}

/**
 * /parts/?check, for the staff: what the website read from the price list, and the rows it did
 * not understand, with their row numbers in the sheet.
 */
function PriceCheck() {
  const prices = usePrices();
  const connected = !!(SHEET_LINKS.ace || SHEET_LINKS.forma);
  return (
    <section className="parts__check band" aria-labelledby="check-title">
      <div className="band__inner">
        <h2 id="check-title" className="parts__h2 t-display">
          Price list check
        </h2>
        {!connected ? (
          <p className="parts__lede">The price list is not connected to the website yet. Once its two tabs are published, their links go into src/data/parts/sheet.ts.</p>
        ) : prices.source === 'none' ? (
          <p className="parts__lede">Reading the price list from Google Sheets…</p>
        ) : (
          <>
            <p className="parts__lede">
              {prices.source === 'live' ? 'Read just now from Google Sheets' : 'Google Sheets could not be reached: this is the copy saved in this browser'}
              {prices.at ? `, ${new Date(prices.at).toLocaleString('en-GB')}` : ''}. ACE parts: {prices.count.ace} rows. FORMA parts: {prices.count.forma} rows.
            </p>
            {prices.problems.length === 0 ? (
              <p className="parts__lede">Every row could be read.</p>
            ) : (
              <table className="partlist partlist--plain">
                <thead>
                  <tr>
                    <th scope="col">Tab</th>
                    <th scope="col">Row</th>
                    <th scope="col">What to change</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.problems.map((p) => (
                    <tr key={`${p.brand}:${p.line}:${p.text}`}>
                      <td>{p.brand === 'ace' ? 'ACE parts' : 'FORMA parts'}</td>
                      <td className="partlist__no">{p.line}</td>
                      <td>{p.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Every machine, by brand: a picture, its name and what its parts page holds. */
function PartsIndex() {
  // Only in the browser: the prerendered page has no address query.
  const [check, setCheck] = useState(false);
  useEffect(() => setCheck(new URLSearchParams(location.search).has('check')), []);
  const machines = PRODUCT_ROUTES.map((r) => {
    const parts: Route = { page: 'parts', id: r.id, model: r.model };
    const tractor = MACHINES[r.id].kind === 'tractor' && r.model && isCatalogueModel(r.model);
    const assemblies = tractor ? assembliesOf(r.model as Parameters<typeof assembliesOf>[0]) : [];
    const numbers = new Set(assemblies.flatMap((a) => a.rows.map((row) => row.number)));
    // Tractors with similar names (DI 305 NG, DI 350 NG) are told apart by their engines.
    const engine = MACHINES[r.id].kind === 'tractor' && r.model ? `${cylindersText(tractorModel(r.model as TractorModelId))}. ` : '';
    return { r, parts, name: machineName(r.id, r.model), brand: brandOf(r.id), assemblies: assemblies.length, numbers: numbers.size, engine };
  });
  return (
    <>
      <section className="parts__intro band">
        <div className="band__inner">
          <p className="kicker">
            <span className="kicker__no">Spare parts</span>
            ACE and FORMA
          </p>
          <h1 className="parts__title t-display">Find your part</h1>
          <p className="parts__lede">
            Choose your machine. Its parts are sorted by where they sit, from the engine to the wheels. For six ACE tractors every part of the catalogue is here, with its number and
            drawing. For the others, tell us the part and we find it.
          </p>
        </div>
      </section>
      {check && <PriceCheck />}
      {(['ace', 'forma'] as const).map((brand) => (
        <section key={brand} className="parts__brand band" aria-labelledby={`brand-${brand}`}>
          <div className="band__inner">
            <h2 id={`brand-${brand}`} className="parts__h2 t-display">
              {brand === 'ace' ? 'ACE tractors' : 'FORMA machines'}
            </h2>
            <ul className="machines">
              {machines
                .filter((m) => m.brand === brand)
                .map((m) => (
                  <li key={pathOf(m.parts)}>
                    <a className="machine-card" {...follow(m.parts)}>
                      <img src={thumbOf(m.r)} alt="" width={264} height={176} loading="lazy" decoding="async" />
                      <span className="machine-card__name t-display">{shortName(m.r.id, m.r.model)}</span>
                      <span className="machine-card__note">{m.engine}
                        {m.numbers ? `${grouped(m.numbers)} part numbers in ${m.assemblies} drawings` : 'Ask for any part'}</span>
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        </section>
      ))}
    </>
  );
}
