import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { COMPANY, whatsApp } from '../../data/company';
import { MACHINES, type ModelId, type ProductId } from '../../data/machines';
import { areasOf, type Area } from '../../data/parts/areas';
import { assembliesOf, assemblyById, doubtful, GROUPS, isCatalogueModel, qtyOn, type Assembly, type CatalogueModel, type PartRow } from '../../data/parts/catalogue';
import { rupees } from '../../data/parts/sheet';
import { machineName, shortName, type Route } from '../../data/routes';
import { cylindersText, DRIVE_LABEL, drivesOf, tractorModel, type TractorModelId } from '../../data/tractors';
import { follow } from '../../lib/navigate';
import { grouped } from '../../lib/text';
import { Segmented } from '../ui/AttachmentToggles';
import { Arrow, WhatsAppIcon } from '../ui/icons';
import { stagePicture } from '../ui/StagePicture';
import { useExperienceStore } from '../../store/useExperienceStore';
import { DrawingView } from './DrawingView';
import { useParts } from './partsState';
import { usePrices, type Prices } from './usePrices';

const Explorer = lazy(() => import('./ExplorerStage'));

/** Parts that are bought most often, found by their names. */
const OFTEN = [
  { label: 'Filters', test: /\bfilter|element\b/i },
  { label: 'Belts', test: /\bbelt\b/i },
  { label: 'Clutch plates', test: /clutch (plate|disc)|friction (plate|disc)/i },
  { label: 'Brake parts', test: /brake (liner|disc|lining|plate)|friction disc/i },
  { label: 'Gaskets and seals', test: /gasket|oil seal/i },
  { label: 'Bearings', test: /\bbearing\b/i },
] as const;

export function MachineParts({ id, model }: { id: ProductId; model?: ModelId }) {
  const kind = MACHINES[id].kind;
  const name = machineName(id, model);
  const short = shortName(id, model);
  const catalogue = kind === 'tractor' && !!model && isCatalogueModel(model);
  const tractor = kind === 'tractor' ? tractorModel((model ?? 'di350') as TractorModelId) : null;
  const drives = useMemo(() => (tractor ? drivesOf(tractor) : []), [tractor]);
  const { area, assembly, part, drive, go, setDrive } = useParts();
  const wanted = drives.includes(drive) ? drive : (drives[0] ?? '2wd');
  // A tractor that comes only one way: its own drive. The 3D tractor follows the choice.
  useEffect(() => {
    if (drives.length && !drives.includes(drive)) setDrive(drives[0]);
  }, [drives, drive, setDrive]);
  useEffect(() => {
    const s = useExperienceStore.getState();
    if (kind === 'tractor' && s.drive !== wanted) s.setTractor(s.tractor, wanted);
  }, [kind, wanted]);
  // A link to a part of the other drive (from the search, say) switches to that drive.
  useEffect(() => {
    const linked = assembly ? assemblyById(assembly) : undefined;
    if (linked?.drive && linked.drive !== wanted && drives.includes(linked.drive)) setDrive(linked.drive);
  }, [assembly, wanted, drives, setDrive]);
  const prices = usePrices();
  // Parts that SAW Motors took off the website leave the lists; their numbers in the drawings go quiet.
  const assemblies = useMemo(
    () =>
      catalogue
        ? assembliesOf(model as CatalogueModel, wanted)
            .map((a) => ({ ...a, rows: a.rows.filter((r) => !prices.hidden(r.number)) }))
            .filter((a) => a.rows.length > 0)
        : [],
    [catalogue, model, wanted, prices],
  );
  const areas = useMemo(() => areasOf(id, model).filter((a) => !catalogue || assemblies.some((s) => s.area === a.id)), [id, model, catalogue, assemblies]);
  const open = assembly ? assemblies.find((a) => a.id === assembly) : undefined;
  const openArea = areas.find((a) => a.id === area);
  const machine: Route = { page: 'product', id, model };
  const pick = useCallback((no: string) => go({ part: no }), [go]);
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  // Phones: the list lies below the window; an opened drawing is brought into view.
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = view.current;
    if (!open || !el || !matchMedia('(max-width: 900px), (orientation: portrait)').matches) return;
    const r = el.getBoundingClientRect();
    if (r.top < 40 || r.bottom > innerHeight) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [open]);
  // Phones: a chosen area, from the list or on the machine, puts the window at the top of the
  // screen, where its parts come out of the machine, with its drawings right below.
  useEffect(() => {
    const el = view.current;
    if (!area || !el || !matchMedia('(max-width: 900px), (orientation: portrait)').matches) return;
    if (Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop)) > 24) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [area]);

  return (
    <>
      <section id="finder" className="parts__work" aria-labelledby="parts-title" data-open={open ? 'drawing' : 'machine'} data-area={area ?? undefined}>
        <div className="parts__stage">
          {/* Over the corner of the machine on wide screens, above it on phones. */}
          <header className="parts__head" data-keep-clear>
            <p className="kicker">
              <span className="kicker__no">Spare parts</span>
              {tractor ? `ACE tractor, ${cylindersText(tractor)}` : MACHINES[id].type}
            </p>
            <h1 id="parts-title" className="parts__title t-display">
              {short}
            </h1>
            <p className="parts__lede">
              {catalogue
                ? `${grouped(new Set(assemblies.flatMap((a) => a.rows.map((r) => r.number))).size)} part numbers in ${assemblies.length} drawings of ACE's catalogue. Choose where the part sits, then find it in the drawing.`
                : `Choose where the part sits. ${COMPANY.name} keeps the common parts in stock and orders the others; tell us what you need.`}
            </p>
          </header>
          <div className="parts__tools" data-keep-clear>
            {drives.length > 1 && catalogue && <Segmented label="Drive" value={wanted} options={drives.map((d) => ({ id: d, label: DRIVE_LABEL[d] }))} onChange={(d) => setDrive(d)} />}
            <a className="parts__machine-link" {...follow(machine)}>
              The {short} in 3D <Arrow />
            </a>
          </div>
          <div className="parts__view" ref={view}>
            <StagePoster />
            {/* Only in the browser: the prerendered page shows the picture. The machine stays
                loaded under a drawing, so Back shows it again at once. */}
            {live && (
              <Suspense fallback={null}>
                <Explorer kind={kind} areas={areas} covered={!!open} />
              </Suspense>
            )}
            {open && (
              <DrawingView
                assembly={open}
                part={part}
                onPick={pick}
                tag={(() => {
                  const row = part ? open.rows.find((r) => r.no === part) : undefined;
                  return row && catalogue ? <PartTag row={row} assembly={open} model={model as CatalogueModel} machine={name} area={openArea} price={prices.of(row.number)} onClose={() => go({ part: null }, true)} /> : null;
                })()}
              />
            )}
          </div>
        </div>
        <div className="parts__panel">
          <Crumbs area={openArea} assembly={open} />
          {open ? (
            <AssemblyParts assembly={open} model={model as CatalogueModel} part={part} name={name} area={openArea} prices={prices} />
          ) : openArea ? (
            <AreaPanel area={openArea} assemblies={assemblies.filter((a) => a.area === openArea.id)} name={name} catalogue={catalogue} prices={prices} />
          ) : (
            <Areas areas={areas} assemblies={assemblies} model={catalogue ? (model as CatalogueModel) : null} />
          )}
        </div>
      </section>

      {catalogue && <AllParts assemblies={assemblies} model={model as CatalogueModel} short={short} areas={areas} />}
    </>
  );
}

/** Until the 3D machine has its paint, its picture. */
function StagePoster() {
  const src = useExperienceStore(stagePicture);
  return src ? <img className="parts__poster" src={src} alt="" width={1280} height={900} decoding="async" fetchPriority="high" /> : null;
}

function Crumbs({ area, assembly }: { area?: Area; assembly?: Assembly }) {
  const go = useParts((s) => s.go);
  if (!area) return null;
  return (
    <nav className="crumbs" aria-label="Where you are">
      <button type="button" onClick={() => go({ area: null })}>
        All areas
      </button>
      <span aria-hidden="true">›</span>
      {assembly ? (
        <button type="button" onClick={() => go({ assembly: null })}>
          {area.name}
        </button>
      ) : (
        <span aria-current="page">{area.name}</span>
      )}
      {assembly && (
        <>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{assembly.name}</span>
        </>
      )}
    </nav>
  );
}

function Areas({ areas, assemblies, model }: { areas: readonly Area[]; assemblies: readonly Assembly[]; model: CatalogueModel | null }) {
  const go = useParts((s) => s.go);
  const [often, setOften] = useState<number | null>(null);
  const found = useMemo(() => {
    if (often === null) return [];
    const test = OFTEN[often].test;
    return assemblies.flatMap((a) => a.rows.filter((r) => test.test(r.name)).map((r) => ({ a, r }))).slice(0, 40);
  }, [often, assemblies]);
  return (
    <>
      <h2 className="panel__title t-display">Where is the part?</h2>
      {model && (
        <div className="often" role="group" aria-label="Often needed">
          <span className="often__label">Often needed</span>
          {OFTEN.map((o, i) => (
            <button key={o.label} type="button" className={`chip ${often === i ? 'is-on' : ''}`} aria-pressed={often === i} onClick={() => setOften(often === i ? null : i)}>
              {o.label}
            </button>
          ))}
        </div>
      )}
      {often !== null ? (
        <ul className="hits-list">
          {found.length === 0 && <li className="hits-list__none">None in the catalogue of this tractor.</li>}
          {found.map(({ a, r }) => (
            <li key={`${a.id}:${r.no}:${r.number}`}>
              <button type="button" onClick={() => go({ area: a.area, assembly: a.id, part: r.no })}>
                <b>{r.name}</b>
                <span>
                  {a.name} · {r.number}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="areas">
          {areas.map((a) => {
            const own = assemblies.filter((s) => s.area === a.id);
            const parts = own.reduce((n, s) => n + s.rows.length, 0);
            return (
              <li key={a.id}>
                <button type="button" className="area" onClick={() => go({ area: a.id })}>
                  <span className="area__name">{a.name}</span>
                  <span className="area__hint">{own.length ? `${own.length} ${own.length === 1 ? 'drawing' : 'drawings'}, ${grouped(parts)} parts` : a.hint}</span>
                  <Arrow />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function AreaPanel({ area, assemblies, name, catalogue, prices }: { area: Area; assemblies: readonly Assembly[]; name: string; catalogue: boolean; prices: Prices }) {
  const go = useParts((s) => s.go);
  const groups = useMemo(() => {
    const out = new Map<string, Assembly[]>();
    for (const a of assemblies) {
      const key = a.group ?? '';
      out.set(key, [...(out.get(key) ?? []), a]);
    }
    return [...out.entries()];
  }, [assemblies]);
  const added = prices.added(name, area);
  return (
    <>
      <h2 className="panel__title t-display">{area.name}</h2>
      <p className="panel__hint">{area.hint}</p>
      {groups.map(([group, list]) => (
        <div key={group || 'all'} className="assemblies">
          {group && <h3 className="assemblies__group">{GROUPS[group] ?? group}</h3>}
          <ul>
            {list.map((a) => (
              <li key={a.id}>
                <button type="button" className="assembly" onClick={() => go({ assembly: a.id })}>
                  <img src={`/parts/ng/${a.drawing}-s.webp`} alt="" width={160} height={110} loading="lazy" decoding="async" />
                  <span className="assembly__name">{a.name}</span>
                  <span className="assembly__count">{a.rows.length} parts</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {added.length > 0 && (
        <div className="assemblies">
          <h3 className="assemblies__group">Also from {COMPANY.name}</h3>
          <table className="partlist">
            <tbody>
              {added.map((r) => (
                <tr key={r.line}>
                  <td>{r.name}</td>
                  <td className="partlist__number">{r.newNumber || r.catalogue || '—'}</td>
                  <td>{r.price !== null ? rupees(r.price) : 'Ask'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!catalogue && assemblies.length === 0 && added.length === 0 && (
        <p className="panel__hint">The drawings of this machine's parts catalogue are not on the site yet. Tell us the part, or send a photo of the old one: we find its number.</p>
      )}
      <a className="button parts__ask" href={whatsApp(`Hello ${COMPANY.name},\nI need a part for my ${name}.\nArea: ${area.name}\nPart: `)} target="_blank" rel="noopener noreferrer">
        <WhatsAppIcon />
        Ask for a part in this area
      </a>
    </>
  );
}

/** What "Add to my list" keeps of a part: its number, its name, and where it sits. */
const listItem = (row: PartRow, price: ReturnType<Prices['of']>, machine: string, area: Area | undefined, assembly: Assembly) => ({
  number: price?.newNumber || row.number,
  name: price?.name || row.name,
  machine,
  where: `${area?.name ?? ''} › ${assembly.name}, no. ${row.no}`,
});

/** WhatsApp message asking for one part. */
const askFor = (row: PartRow, price: ReturnType<Prices['of']>, machine: string, area: Area | undefined, assembly: Assembly) =>
  whatsApp(`Hello ${COMPANY.name},\nI need this part for my ${machine}:\n${price?.name || row.name}\nPart number: ${price?.newNumber || row.number}\n(${area?.name ?? ''} › ${assembly.name}, no. ${row.no})`);

/**
 * The chosen part, in a bar above its drawing, so it covers none of it: its number in the
 * drawing, its name and, large, its part number to copy or ask for. It shows wherever the part was
 * chosen, in the drawing or in the list, so on a phone the number is in view without scrolling.
 */
function PartTag({ row, assembly, model, machine, area, price, onClose }: { row: PartRow; assembly: Assembly; model: CatalogueModel; machine: string; area?: Area; price: ReturnType<Prices['of']>; onClose: () => void }) {
  const add = useParts((s) => s.add);
  const number = price?.newNumber || row.number;
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState(false);
  useEffect(() => {
    setCopied(false);
    setAdded(false);
  }, [number]);
  const copy = () =>
    void navigator.clipboard?.writeText(number).then(
      () => setCopied(true),
      () => undefined,
    );
  return (
    <div className="parttag" role="status" aria-live="polite">
      <span className="parttag__no">{row.no}</span>
      <p className="parttag__what">
        <span className="parttag__name">{price?.name || row.name}</span>
        <span className="parttag__facts">
          <span>Qty {qtyOn(row, model)}</span>
          <span>{price?.price != null ? rupees(price.price) : 'Ask for the price'}</span>
          {price?.stock && <span>{price.stock === 'yes' ? 'In stock' : 'We order it'}</span>}
        </span>
        {doubtful(row.number) && <span className="parttag__note">Printed so in the catalogue: please ask us.</span>}
      </p>
      <button type="button" className="parttag__close" onClick={onClose} aria-label="Close the part">
        ✕
      </button>
      <div className="parttag__line">
        <span className="parttag__number">
          <span className="parttag__label">Part number</span>
          <strong>{number}</strong>
        </span>
        <button type="button" className="parttag__copy" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
        <span className="parttag__actions">
          <button
            type="button"
            className="parttag__add"
            title={added ? 'In your list' : 'Add to my list'}
            onClick={() => {
              add(listItem(row, price, machine, area, assembly));
              setAdded(true);
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d={added ? 'M4 12.5l5 5L20 6.5' : 'M3 6h12M3 12h12M3 18h7M18 14v8M14 18h8'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="parttag__text">{added ? 'In your list' : 'Add to my list'}</span>
          </button>
          <a className="parttag__ask" href={askFor(row, price, machine, area, assembly)} target="_blank" rel="noopener noreferrer" title="Ask for it on WhatsApp">
            <WhatsAppIcon />
            <span className="parttag__text">Ask for it</span>
          </a>
        </span>
      </div>
    </div>
  );
}

function AssemblyParts({ assembly, model, part, name, area, prices }: { assembly: Assembly; model: CatalogueModel; part: string | null; name: string; area?: Area; prices: Prices }) {
  const { go, add } = useParts();
  const chosen = useRef<HTMLTableRowElement>(null);
  // Beside the drawing the list scrolls on its own to the chosen row. On a phone the list is the
  // page below the drawing: it stays where it is, the part's tag on the drawing shows the number.
  useEffect(() => {
    const row = chosen.current;
    const panel = row?.closest<HTMLElement>('.parts__panel');
    if (!row || !panel || getComputedStyle(panel).overflowY === 'visible') return;
    const r = row.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    if (r.top < p.top + 8 || r.bottom > p.bottom - 8) panel.scrollBy({ top: r.top - p.top - p.height / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [part]);
  return (
    <>
      <h2 className="panel__title t-display">{assembly.name}</h2>
      <p className="panel__hint">
        {assembly.group && `${GROUPS[assembly.group]}. `}Tap a part in the drawing or in the list.{assembly.note && ` ${assembly.note}`}
      </p>
      <table className="partlist">
        <thead>
          <tr>
            <th scope="col">No.</th>
            <th scope="col">Part</th>
            <th scope="col">Qty</th>
          </tr>
        </thead>
        <tbody>
          {assembly.rows.map((r, i) => {
            const on = r.no === part;
            const price = prices.of(r.number);
            return [
              <tr key={`${r.no}:${r.number}:${i}`} ref={on ? chosen : undefined} className={on ? 'is-on' : undefined} onClick={() => go({ part: on ? null : r.no }, true)}>
                <td className="partlist__no">{r.no}</td>
                <td>
                  {/* The row answers a tap anywhere; the button makes it reachable by keyboard. */}
                  <button type="button" className="partlist__pick" aria-expanded={on}>
                    <span className="partlist__name">{price?.name || r.name}</span>
                    <span className="partlist__number">{price?.newNumber || r.number}</span>
                  </button>
                </td>
                <td className="partlist__qty">{qtyOn(r, model)}</td>
              </tr>,
              on && (
                <tr key={`${r.no}:${i}:more`} className="partlist__more">
                  <td colSpan={3}>
                    <PartCard row={r} assembly={assembly} model={model} name={name} area={area} price={price} onAdd={() => add(listItem(r, price, name, area, assembly))} />
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </>
  );
}

function PartCard({ row, assembly, model, name, area, price, onAdd }: { row: PartRow; assembly: Assembly; model: CatalogueModel; name: string; area?: Area; price: ReturnType<Prices['of']>; onAdd: () => void }) {
  const [added, setAdded] = useState(false);
  const number = price?.newNumber || row.number;
  const facts: [string, ReactNode][] = [
    ['Part number', <span key="n" className="partcard__number">{number}{doubtful(row.number) && ' (printed so in the catalogue, please ask us)'}</span>],
    ...(price?.newNumber ? ([['Catalogue number', row.number]] as [string, ReactNode][]) : []),
    ['Quantity in the tractor', String(qtyOn(row, model))],
    ...(row.remark ? ([['Remark', row.remark]] as [string, ReactNode][]) : []),
    ...(row.interchange ? ([['Interchangeability', row.interchange]] as [string, ReactNode][]) : []),
    ...(row.cutOff ? ([['Cut off number', row.cutOff]] as [string, ReactNode][]) : []),
    ['Price', price?.price != null ? rupees(price.price) : 'Ask for the price'],
    ...(price?.stock ? ([['In stock', price.stock === 'yes' ? 'Yes' : 'Not now, we order it']] as [string, ReactNode][]) : []),
    ...(price?.note ? ([['Note', price.note]] as [string, ReactNode][]) : []),
  ];
  return (
    <div className="partcard">
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="partcard__actions">
        <button
          type="button"
          className="button button--line"
          onClick={(e) => {
            e.stopPropagation();
            onAdd();
            setAdded(true);
          }}
        >
          {added ? 'In your list' : 'Add to my list'}
        </button>
        <a
          className="button"
          href={askFor(row, price, name, area, assembly)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          <WhatsAppIcon />
          Ask for this part
        </a>
      </div>
    </div>
  );
}

/**
 * Every part of the tractor, by area, closed: for searching the page and for search engines.
 * Thousands of rows: drawn again only when the tractor or its drive changes, not for each part chosen.
 */
const AllParts = memo(function AllParts({ assemblies, model, short, areas }: { assemblies: readonly Assembly[]; model: CatalogueModel; short: string; areas: readonly Area[] }) {
  return (
    <section className="parts__all band on-powder" aria-labelledby="all-parts">
      <div className="band__inner">
        <h2 id="all-parts" className="parts__h2 t-display">
          All parts of the {short}
        </h2>
        <p className="parts__lede">Each part with ACE's part number and its quantity in the tractor. Open an area, or search the page.</p>
        {areas.map((area) => {
          const own = assemblies.filter((a) => a.area === area.id);
          if (!own.length) return null;
          return (
            <details key={area.id} className="all-area">
              <summary className="t-display">{area.name}</summary>
              {own.map((a) => (
                <div key={a.id} className="all-assembly">
                  <h3>
                    {a.name}
                    {a.group && <small>{GROUPS[a.group]}</small>}
                  </h3>
                  <table className="partlist partlist--plain">
                    <tbody>
                      {a.rows.map((r, i) => (
                        <tr key={`${r.no}:${r.number}:${i}`}>
                          <td className="partlist__no">{r.no}</td>
                          <td>{r.name}</td>
                          <td className="partlist__number">{r.number}</td>
                          <td className="partlist__qty">{qtyOn(r, model)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </details>
          );
        })}
      </div>
    </section>
  );
});
