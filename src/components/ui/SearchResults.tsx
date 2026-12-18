import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CATEGORIES } from '../../data/categories';
import { COMPANY, whatsApp } from '../../data/company';
import { pathOf } from '../../data/routes';
import { related, search, type Entry } from '../../data/searchIndex';
import { thumbOf } from '../../data/thumbs';
import { go } from '../../lib/navigate';
import { Arrow, DownloadIcon, PhoneIcon, WhatsAppIcon } from './icons';
import { closeSearch } from './Search';

const MANY = 7;

type PartsSearch = typeof import('../../data/parts/partsSearch');
/** The parts catalogue comes with the first search that could mean a part. */
let partsSearch: PartsSearch | null = null;
const loadParts = () => import('../../data/parts/partsSearch');
const GROUPS: { title: string; kinds: readonly Entry['kind'][] }[] = [
  { title: 'Machines', kinds: ['machine', 'category'] },
  { title: 'Leaflets', kinds: ['leaflet'] },
  { title: 'Contact and service', kinds: ['help'] },
];

const iconOf = ({ href = '', kind }: Entry) => (kind === 'leaflet' ? <DownloadIcon /> : href.startsWith('tel:') ? <PhoneIcon /> : href.includes('wa.me') ? <WhatsAppIcon /> : <Arrow />);

/** Every result is a real link. Machines go the way of every product click, to Chapter 1. */
function Result({ e }: { e: Entry }) {
  const away = e.href?.startsWith('http');
  return (
    <li>
      <a
        className="hit"
        href={e.route ? pathOf(e.route) : e.href}
        download={e.download}
        target={away ? '_blank' : undefined}
        rel={away ? 'noopener noreferrer' : undefined}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          if (e.route) event.preventDefault();
          if (!e.download) closeSearch();
          if (e.route) go(e.route);
        }}
      >
        <span className="hit__picture" data-none={e.thumb ? undefined : ''}>
          {e.thumb ? <img src={e.thumb} width={264} height={176} alt="" decoding="async" /> : iconOf(e)}
        </span>
        <span className="hit__text">
          <strong>{e.title}</strong>
          <span>{e.sub}</span>
        </span>
        <span className="hit__go">{iconOf(e)}</span>
      </a>
    </li>
  );
}

const List = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="hits">
    <h2 className="hits__title">{title}</h2>
    <ul className="hits__list">{children}</ul>
  </section>
);

const TRY = ['25 ton crane', 'JCB', '50 HP', 'DI 350 NG', 'Clutch plate', 'रोलर'];

/** The parts found, right after the machines. */
function PartsAfter({ after, found, children }: { after: boolean; found: readonly import('../../data/parts/partsSearch').PartHit[]; children?: ReactNode }) {
  return (
    <>
      {children}
      {after && found.length > 0 && (
        <List title="Parts">
          {found.map((p) => (
            <PartResult key={p.number} p={p} />
          ))}
        </List>
      )}
    </>
  );
}

const PartIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2.8 14 5l3-.6.6 3L20 9l-1 2.9L20.6 15 17.6 16l-.6 3-3-.6-2 2.2-2-2.2-3 .6-.6-3L3.4 15l1.6-3.1L4 9l2.4-1.6.6-3 3 .6z" />
    <circle cx="12" cy="12" r="3.2" />
  </svg>
);

/** Before anything is typed: the categories, and a few searches to try. */
function Start({ onPick }: { onPick: (q: string) => void }) {
  return (
    <>
      <List title="Categories">
        {CATEGORIES.filter((c) => c.product).map((c) => (
          <Result
            key={c.id}
            e={{ id: c.id, kind: 'category', title: `${c.brand === 'ace' ? 'ACE' : 'FORMA'} ${c.name.replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase())}`, sub: c.models.map((m) => m.name.replace(/^FORMA |^ACE (?=DI|VEER)/, '')).join(', '), route: { page: 'product', id: c.product! }, thumb: thumbOf(c.models[c.models.length - 1].route), words: new Map(), measures: [] }}
          />
        ))}
      </List>
      <div className="search__try">
        <span>For example</span>
        {TRY.map((q) => (
          <button key={q} type="button" onClick={() => onPick(q)}>
            {q}
          </button>
        ))}
      </div>
    </>
  );
}

/** A part: its name, number and the tractors it fits, to its place in the drawing. */
function PartResult({ p }: { p: import('../../data/parts/partsSearch').PartHit }) {
  return (
    <li>
      <a className="hit" href={p.href} onClick={() => closeSearch()}>
        <span className="hit__picture" data-none="">
          <PartIcon />
        </span>
        <span className="hit__text">
          <strong>{p.name}</strong>
          <span>
            {p.number} · {p.fits.join(', ')} · {p.where}
          </span>
        </span>
        <span className="hit__go">
          <Arrow />
        </span>
      </a>
    </li>
  );
}

export default function SearchResults({ query, onPick, onListed }: { query: string; onPick: (q: string) => void; onListed: (q: string) => void }) {
  const typed = query.trim();
  const [parts, setParts] = useState<PartsSearch | null>(partsSearch);
  const [failed, setFailed] = useState(false);
  const waiting = !parts && !failed && typed.length >= 2;
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    loadParts().then(
      (m) => {
        partsSearch = m;
        if (alive) setParts(m);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [waiting]);
  const hits = useMemo(() => (typed ? search(typed) : []), [typed]);
  // Parts come before the machines only where no machine fits well (`partsFirst`). Then Enter
  // waits for them; otherwise it opens the first machine at once.
  const clear = (hits[0]?.score ?? 0) >= 6;
  useEffect(() => {
    if (!waiting || clear) onListed(query);
  }, [query, onListed, waiting, clear]);
  if (!typed) return <Start onPick={onPick} />;
  // Far weaker hits than the best one only make the list long.
  const good = hits.filter((h) => h.score >= hits[0].score * 0.42).map((h) => h.entry);
  const beside = related(good);
  const found = parts ? parts.searchParts(typed) : [];
  // "Crank case" is near "crane": weak machine hits come after the parts.
  const partsFirst = found.length > 0 && !clear;
  const count = good.length + found.length;
  const none = count === 0 && !waiting;
  return (
    <>
      <p className="search__count" role="status">
        {count ? `${count} ${count === 1 ? 'result' : 'results'}` : none ? `Nothing found for “${typed}”` : 'Searching'}
      </p>
      {none && (
        <a className="search__ask" href={whatsApp(`Hello ${COMPANY.name},\nI am looking for: ${typed}`)} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon />
          <span>
            <strong>Ask us on WhatsApp</strong>
            The message already says what you are looking for.
          </span>
        </a>
      )}
      {partsFirst && <PartsAfter after found={found} />}
      {GROUPS.map(({ title, kinds }, i) => {
        const own = good.filter((e) => kinds.includes(e.kind)).slice(0, MANY);
        return (
          <PartsAfter key={title} after={i === 0 && !partsFirst} found={found}>
            {own.length > 0 && (
              <List title={title}>
                {own.map((e) => (
                  <Result key={e.id} e={e} />
                ))}
              </List>
            )}
          </PartsAfter>
        );
      })}
      {beside.length > 0 && (
        <List title="Related machines">
          {beside.map((e) => (
            <Result key={e.id} e={e} />
          ))}
        </List>
      )}
    </>
  );
}
