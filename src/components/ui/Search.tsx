import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useRef, useState } from 'react';
import { setStageCovered, stage } from '../../lib/stage';
import { SearchIcon } from './icons';

/**
 * One search for the whole site: fields and buttons that open the same window. The window is in
 * the page from the start, because a phone only shows its keyboard when the input gets the focus
 * inside the tap itself. The index and the results load when someone reaches for the search.
 */
const load = () => import('./SearchResults');
const SearchResults = lazy(load);
const warm = () => void load().catch(() => undefined);

const PLACEHOLDER = 'Search machines, models or parts';
const refs = { dialog: null as HTMLDialogElement | null, input: null as HTMLInputElement | null };
/** What the stage was doing before the window opened. */
let before: { covered: boolean } | null = null;

export function openSearch(): void {
  const { dialog, input } = refs;
  if (!dialog || dialog.open) return;
  warm();
  before = { covered: stage.covered };
  setStageCovered(true); // nothing to see behind the window, so nothing to draw
  dialog.showModal();
  input?.focus();
  input?.select();
}
export function closeSearch(): void {
  if (before) setStageCovered(before.covered);
  before = null;
  if (refs.dialog?.open) refs.dialog.close();
}

/** Looks like a field and opens the window. In a top bar it shrinks to its magnifier where room is short. */
export function SearchButton({ className = '', look = 'field' }: { className?: string; look?: 'field' | 'bar' }) {
  return (
    <button type="button" className={`search-button search-button--${look} ${className}`} onClick={openSearch} onPointerEnter={warm} onFocus={warm} aria-label={PLACEHOLDER} aria-haspopup="dialog">
      <SearchIcon />
      <span aria-hidden="true">{look === 'bar' ? 'Search' : PLACEHOLDER}</span>
    </button>
  );
}

export function SearchDialog() {
  const [query, setQuery] = useState('');
  const [used, setUsed] = useState(false);
  const shown = useDeferredValue(query);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** The query whose results are listed, and whether Enter waits for those of a newer one. */
  const listed = useRef<string | null>(null);
  const waiting = useRef(false);
  const openFirst = () => body.current?.querySelector<HTMLElement>('.hit')?.click();
  const onListed = useCallback((q: string) => {
    listed.current = q;
    if (!waiting.current || q !== refs.input?.value) return;
    waiting.current = false;
    openFirst();
  }, []);

  useEffect(() => {
    const el = dialog.current!;
    refs.dialog = el;
    // "/" opens the search, as on many sites, unless someone is writing.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      openSearch();
    };
    // The page behind must not scroll; the list scrolls by itself.
    const hold = (e: Event) => {
      const list = body.current;
      if (!list || !(e.target instanceof Node) || !list.contains(e.target) || list.scrollHeight <= list.clientHeight) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    el.addEventListener('wheel', hold, { passive: false });
    el.addEventListener('touchmove', hold, { passive: false });
    return () => {
      refs.dialog = null;
      removeEventListener('keydown', onKey);
      el.removeEventListener('wheel', hold);
      el.removeEventListener('touchmove', hold);
    };
  }, []);

  /** Arrow keys walk through the results; typing goes on in the field. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const list = [...(body.current?.querySelectorAll<HTMLElement>('a[href], button') ?? [])];
    const at = list.indexOf(document.activeElement as HTMLElement);
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (step) {
      e.preventDefault();
      const next = at + step;
      if (next < 0) refs.input?.focus();
      else list[Math.min(next, list.length - 1)]?.focus();
    } else if (e.key === 'Enter' && document.activeElement === refs.input) {
      e.preventDefault();
      // Typed faster than the list could follow: it opens the hit as soon as it is there.
      if (query.trim()) {
        if (listed.current === query) openFirst();
        else waiting.current = true;
      }
    } else if (at >= 0 && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') refs.input?.focus();
  };

  return (
    <dialog
      ref={dialog}
      className="search"
      aria-label="Search"
      onClose={() => {
        waiting.current = false;
        closeSearch();
      }}
      onToggle={(e) => e.currentTarget.open && setUsed(true)}
      onKeyDown={onKeyDown}
      onClick={(e) => e.target === e.currentTarget && closeSearch()}
    >
      <div className="search__window">
        <form className="search__bar" role="search" onSubmit={(e) => e.preventDefault()}>
          <SearchIcon />
          <input
            ref={(el) => void (refs.input = el)}
            className="search__input"
            type="search"
            name="q"
            value={query}
            onChange={(e) => {
              waiting.current = false;
              setUsed(true);
              setQuery(e.target.value);
              body.current?.scrollTo({ top: 0 });
            }}
            placeholder={PLACEHOLDER}
            aria-label={PLACEHOLDER}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
          />
          <button type="button" className="search__close" onClick={closeSearch}>
            Close
          </button>
        </form>
        <div className="search__body" ref={body}>
          {used && (
            <Suspense fallback={<p className="search__wait">Loading the search</p>}>
              <SearchResults query={shown} onPick={setQuery} onListed={onListed} />
            </Suspense>
          )}
        </div>
      </div>
    </dialog>
  );
}
