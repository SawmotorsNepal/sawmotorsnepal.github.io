import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getChapterContent, type ChapterContent } from '../../data/chapters';
import { MACHINES } from '../../data/machines';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { layOut, whenIdle } from '../../lib/idle';
import { smoothstep } from '../../lib/tracks';
import { useTicker } from './useTicker';
import { BoomVariantPanel } from './LoadChartTable';
import { CoolantPanel, ExhaustPanel, PowerPanel } from './EnginePanels';
import { SceneTabs } from './SceneTabs';
import { DipperPanel } from './DipperPanel';
import { CompactionPanel } from './CompactionPanel';
import { AttachmentToggles } from './AttachmentToggles';
import { TractorDrivePanel, TractorModelPanel, TractorWorkPanel, useTractor } from './TractorPanel';

/** Opacity of a panel as a pure function of the chapter coordinate. */
function panelOpacity({ window: [from, to], scene }: ChapterContent, cf: number): number {
  // Chapter 2 is three times as long as the others, so its fades span fewer units.
  const k = scene ? 0.3 : 1;
  return smoothstep(from - 0.06 * k, from + 0.02 * k, cf) * (1 - smoothstep(to - 0.1 * k, to, cf));
}

function Extra({ c }: { c: ChapterContent }) {
  if (c.extra === 'power') return <PowerPanel />;
  if (c.extra === 'coolant') return <CoolantPanel />;
  if (c.extra === 'exhaust') return <ExhaustPanel />;
  if (c.extra === 'boomVariant') return <BoomVariantPanel />;
  if (c.extra === 'dipper') return <DipperPanel />;
  if (c.extra === 'compaction') return <CompactionPanel />;
  if (c.extra === 'attachments') return <AttachmentToggles />;
  if (c.extra === 'tractorModel') return <TractorModelPanel />;
  if (c.extra === 'tractorWork') return <TractorWorkPanel />;
  if (c.extra === 'tractorDrive') return <TractorDrivePanel />;
  return null;
}

/** Things to switch or follow come before the figures; load charts come after them. */
const controlsFirst = (c: ChapterContent) => !!c.scene || c.extra === 'attachments' || !!c.extra?.startsWith('tractor');

/**
 * Fixed chapter panels for Chapters 1–5 (Chapter 2 has four, see SceneTabs). On portrait screens they
 * become a bottom sheet: closed it shows the essentials and lets every swipe scroll the
 * story, opened it scrolls through the full specification. Their visibility is driven by the ticker
 * straight from `transient.cf` (scroll-synced, zero React renders while scrolling).
 */
export function ChapterOverlay() {
  const product = useExperienceStore((s) => s.activeProduct);
  const { model, drive } = useTractor();
  const chapters = useMemo(() => getChapterContent(MACHINES[product], model, drive), [product, model, drive]);
  // A model or drive switch keeps the panel on screen; only the figures that changed light up.
  const facts = useMemo(() => new Set(chapters.flatMap((c) => c.stats.map((s) => `${c.index}${s.label}${s.value}`))), [chapters]);
  const before = useRef({ product, facts });
  const last = before.current;
  useEffect(() => {
    before.current = { product, facts };
  }, [product, facts]);
  const isNew = (c: ChapterContent, s: { label: string; value: string }) => last.product === product && last.facts !== facts && !last.facts.has(`${c.index}${s.label}${s.value}`);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const chapter = useExperienceStore((s) => s.activeChapter);
  const scene = useExperienceStore((s) => s.scene);
  const [open, setOpen] = useState(false);
  // A new scene always starts with a closed sheet, so the machine is visible.
  useEffect(() => setOpen(false), [product, chapter, scene]);

  // A product click lands on Chapter 1, so its panel is needed at once; the others follow in idle time.
  useLayoutEffect(() => {
    if (transient.cf >= 0) layOut(panels.current[0]);
    return whenIdle(panels.current.map((el) => () => layOut(el)));
  }, [product]);

  useTicker(() => {
    const cf = transient.cf;
    for (let i = 0; i < chapters.length; i++) {
      const el = panels.current[i];
      if (!el) continue;
      const o = panelOpacity(chapters[i], cf);
      // Cache on the element itself so freshly mounted panels always get styled.
      const prev = el.dataset.o === undefined ? -1 : Number(el.dataset.o);
      if (Math.abs(prev - o) < 0.002) continue;
      el.dataset.o = o.toFixed(4);
      if (o > 0) layOut(el);
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - o) * 26).toFixed(1)}px, 0)`;
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
      el.setAttribute('aria-hidden', o > 0.5 ? 'false' : 'true');
    }
  });

  return (
    <div className="overlay" key={product}>
      {chapters.map((c, i) => (
        <section
          key={i}
          ref={(el) => void (panels.current[i] = el)}
          className={`panel panel--${c.side} ${c.extra ? 'panel--has-extra' : ''} ${open ? 'is-open' : ''}`}
          data-chapter={c.index}
          data-scene={c.scene}
          style={{ opacity: 0, visibility: 'hidden' }}
          aria-labelledby={`panel-title-${i}`}
        >
          <div className="panel__scroll" id={`panel-body-${i}`}>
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
          </div>
          <button className="panel__more" aria-expanded={open} aria-controls={`panel-body-${i}`} onClick={() => setOpen(!open)}>
            {open ? 'Show the machine' : 'All details'}
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M4 12.5l6-6 6 6" />
            </svg>
          </button>
        </section>
      ))}
    </div>
  );
}
