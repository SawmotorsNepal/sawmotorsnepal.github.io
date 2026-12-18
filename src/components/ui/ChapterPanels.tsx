import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { getChapterContent, type ChapterContent } from '../../data/chapters';
import { transient, useExperienceStore, useStageSpec, type ChapterIndex } from '../../store/useExperienceStore';
import { layOut, whenIdle } from '../../lib/idle';
import { layout } from '../../lib/layout';
import { smoothstep } from '../../lib/tracks';
import { chapterId } from '../scroll/ScrollController';
import { useTicker } from './useTicker';
import { BoomVariantPanel } from './LoadChartTable';
import { TruckTablePanel } from './LoadTable';
import { CoolantPanel, ExhaustPanel, PowerPanel } from './EnginePanels';
import { SceneTabs } from './SceneTabs';
import { LeafletLink } from './Leaflet';
import { DipperPanel } from './DipperPanel';
import { CompactionPanel } from './CompactionPanel';
import { AttachmentToggles } from './AttachmentToggles';
import { CraneDrivePanel, CraneModelPanel } from './CranePanel';
import { TractorDrivePanel, TractorModelPanel, TractorWorkPanel, useTractor } from './TractorPanel';

const CHAPTERS: readonly ChapterIndex[] = [1, 2, 3, 4, 5];

/** Opacity of a panel as a pure function of the chapter coordinate. */
function panelOpacity({ index, window: [from, to], scene }: ChapterContent, cf: number): number {
  // Chapter 2 is three times as long as the others, so its fades span fewer units.
  const k = scene ? 0.3 : 1;
  // Chapter 1 is there when a machine arrives. The others wait until the machine has made room.
  const [start, there] = index === 1 ? [0.06, 0.02] : [0.025, 0.04];
  return smoothstep(from - start * k, from + there * k, cf) * (1 - smoothstep(to - 0.1 * k, to, cf));
}

function Extra({ c }: { c: ChapterContent }) {
  if (c.extra === 'power') return <PowerPanel />;
  if (c.extra === 'coolant') return <CoolantPanel />;
  if (c.extra === 'exhaust') return <ExhaustPanel />;
  if (c.extra === 'boomVariant') return <BoomVariantPanel />;
  if (c.extra === 'loadTable') return <TruckTablePanel />;
  if (c.extra === 'dipper') return <DipperPanel />;
  if (c.extra === 'compaction') return <CompactionPanel />;
  if (c.extra === 'attachments') return <AttachmentToggles />;
  if (c.extra === 'craneModel') return <CraneModelPanel />;
  if (c.extra === 'craneDrive') return <CraneDrivePanel />;
  if (c.extra === 'tractorModel') return <TractorModelPanel />;
  if (c.extra === 'tractorWork') return <TractorWorkPanel />;
  if (c.extra === 'tractorDrive') return <TractorDrivePanel />;
  return null;
}

/** Things to switch or follow come before the figures; load charts come after them. */
const controlsFirst = (c: ChapterContent) => !!c.scene || c.extra === 'attachments' || /^(tractor|crane)/.test(c.extra ?? '');

/**
 * Chapters 1–5. Each chapter is a section of the page with its panels inside (Chapter 2 has
 * four, see SceneTabs). What they do depends on the layout (lib/layout.ts):
 *
 *   beside    The sections are pure scroll length; the panels are fixed next to the machine.
 *             Their visibility is driven by the ticker straight from `transient.cf`
 *             (scroll-synced, zero React renders while scrolling).
 *   reading   The panels are the text of the page and scroll past the stage. The CSS shows
 *             them all, also before the app has started.
 */
export function ChapterPanels() {
  const product = useExperienceStore((s) => s.activeProduct);
  const spec = useStageSpec();
  const { model, drive } = useTractor();
  const chapters = useMemo(() => getChapterContent(spec, model, drive), [spec, model, drive]);
  // A model or drive switch keeps the panel on screen; only the figures that changed light up.
  const facts = useMemo(() => new Set(chapters.flatMap((c) => c.stats.map((s) => `${c.index}${s.label}${s.value}`))), [chapters]);
  const before = useRef({ product, facts });
  const last = before.current;
  useEffect(() => {
    before.current = { product, facts };
  }, [product, facts]);
  const isNew = (c: ChapterContent, s: { label: string; value: string }) => last.product === product && last.facts !== facts && !last.facts.has(`${c.index}${s.label}${s.value}`);
  const panels = useRef<(HTMLElement | null)[]>([]);
  useKeepPlace(panels, chapters);

  // A product click lands on Chapter 1, so its panel is needed at once; the others follow in idle time.
  useLayoutEffect(() => {
    if (transient.cf >= 0) layOut(panels.current[0]);
    return whenIdle(panels.current.map((el) => () => layOut(el)));
  }, [product]);

  useTicker(() => {
    if (layout.reading) {
      for (const el of panels.current) if (el?.hasAttribute('aria-hidden')) el.removeAttribute('aria-hidden');
      return;
    }
    const cf = transient.cf;
    for (let i = 0; i < chapters.length; i++) {
      const el = panels.current[i];
      if (!el) continue;
      const o = panelOpacity(chapters[i], cf);
      const hidden = o > 0.5 ? 'false' : 'true';
      if (el.getAttribute('aria-hidden') !== hidden) el.setAttribute('aria-hidden', hidden);
      // Cache on the element itself so freshly mounted panels always get styled.
      const prev = el.dataset.o === undefined ? -1 : Number(el.dataset.o);
      if (Math.abs(prev - o) < 0.002) continue;
      el.dataset.o = o.toFixed(4);
      if (o > 0) layOut(el);
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - o) * 26).toFixed(1)}px, 0)`;
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
    }
  });

  return CHAPTERS.map((n) => (
    <div key={n} id={chapterId(n)} className="chapter" data-chapter={n}>
      {n === 1 && <i className="chapter__start" aria-hidden="true" />}
      {chapters.map(
        (c, i) =>
          c.index === n && (
            <section
              key={`${product}-${i}`}
              ref={(el) => void (panels.current[i] = el)}
              className={`panel panel--${c.side}`}
              data-chapter={c.index}
              data-scene={c.scene}
              data-from={c.window[0]}
              data-to={c.window[1]}
              style={{ opacity: 0, visibility: 'hidden' }}
              aria-labelledby={`panel-title-${i}`}
            >
              <div className="panel__scroll">
                <p className="kicker">
                  <span className="kicker__no">Chapter {c.index}</span>
                  <span className="kicker__text">{c.kicker}</span>
                </p>
                {c.scene && <SceneTabs active={c.scene} />}
                <h2 className="panel__title t-display" id={`panel-title-${i}`}>
                  {c.title}
                </h2>
                {c.lead && <p className="panel__lead">{c.lead}</p>}
                <p className="panel__body">{c.body}</p>
                {controlsFirst(c) && <Extra c={c} />}
                <dl className="stats">
                  {c.stats.map((s, j) => (
                    <div key={j} className="stats__row">
                      <dt>{s.label}</dt>
                      <dd key={s.value} className={isNew(c, s) ? 'is-new' : undefined}>
                        {s.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {!controlsFirst(c) && <Extra c={c} />}
                {c.index === 1 && <LeafletLink />}
              </div>
            </section>
          ),
      )}
    </div>
  ));
}

/**
 * Reading layout: switching the model or the drive rewrites the figures of every chapter, so
 * the text above the reader can become longer or shorter. The panel in view keeps its place.
 */
function useKeepPlace(panels: { current: (HTMLElement | null)[] }, chapters: readonly ChapterContent[]) {
  const held = useRef<{ el: HTMLElement; top: number } | null>(null);
  useEffect(
    () =>
      useExperienceStore.subscribe((s, old) => {
        if (!layout.reading || s.resetToken !== old.resetToken || (s.tractor === old.tractor && s.drive === old.drive && s.crane === old.crane)) return;
        const el = panels.current.find((p) => p && p.getBoundingClientRect().bottom > layout.rest + 24);
        held.current = el ? { el, top: el.getBoundingClientRect().top } : null;
      }),
    [panels],
  );
  useLayoutEffect(() => {
    const place = held.current;
    held.current = null;
    if (!place?.el.isConnected) return;
    const moved = place.el.getBoundingClientRect().top - place.top;
    if (Math.abs(moved) > 0.5) window.scrollBy({ top: moved, behavior: 'instant' });
  }, [chapters]);
}
