import { useRef } from 'react';
import { chapterName } from '../../data/chapters';
import { MACHINES } from '../../data/machines';
import { CHAPTER_COUNT, transient, useExperienceStore, type ChapterIndex } from '../../store/useExperienceStore';
import { scrollToChapter } from '../scroll/ScrollController';
import { useTicker } from './useTicker';

const CHAPTERS = Array.from({ length: CHAPTER_COUNT }, (_, i) => (i + 1) as ChapterIndex);

/** Vertical chapter indicator with per-chapter progress fill (ticker-driven). */
export function ChapterRail() {
  const active = useExperienceStore((s) => s.activeChapter);
  const kind = useExperienceStore((s) => MACHINES[s.activeProduct].kind);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);

  useTicker(() => {
    const cf = transient.cf;
    for (let i = 0; i < CHAPTER_COUNT; i++) {
      const el = fills.current[i];
      if (!el) continue;
      const p = Math.min(1, Math.max(0, cf - i));
      const v = p.toFixed(3);
      if (el.style.getPropertyValue('--p') !== v) el.style.setProperty('--p', v);
    }
  });

  return (
    <nav className="rail" aria-label="Chapters">
      {CHAPTERS.map((n) => (
        <button
          key={n}
          className={`rail__item ${active === n ? 'is-active' : ''}`}
          onClick={() => scrollToChapter(n)}
          aria-current={active === n ? 'step' : undefined}
        >
          <span className="rail__num">{n}</span>
          <span className="rail__label">{chapterName(kind, n)}</span>
          <span className="rail__track">
            <span className="rail__fill" ref={(el) => void (fills.current[n - 1] = el)} />
          </span>
        </button>
      ))}
    </nav>
  );
}
