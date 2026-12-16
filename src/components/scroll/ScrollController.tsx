import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import {
  CHAPTER_COUNT,
  transient,
  useExperienceStore,
  type ChapterIndex,
} from '../../store/useExperienceStore';
import { sceneAt } from '../../data/engineScenes';
import { setStageCovered, wake } from '../../lib/stage';
import { clamp } from '../../lib/tracks';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

/**
 * Measurement triggers. They have no callbacks of their own: they exist so GSAP
 * keeps exact, resize-aware pixel ranges for the intro and each chapter section.
 * A single master trigger converts the scroll position into the continuous
 * chapter coordinate `cf` using those ranges — one writer, no ordering races.
 */
const triggers: { intro: ScrollTrigger | null; chapters: ScrollTrigger[] } = { intro: null, chapters: [] };

export const chapterId = (n: ChapterIndex) => `chapter-${n}`;

/** Scroll offset (px) at which chapter `n` begins — cf === n − 1 exactly. */
export function chapterOffset(n: ChapterIndex): number {
  const st = triggers.chapters[n - 1];
  if (st) return st.start;
  const el = document.getElementById(chapterId(n));
  return el ? el.getBoundingClientRect().top + window.scrollY : 0;
}

function computeCf(scroll: number): number {
  const ch = triggers.chapters;
  if (!ch.length) return 0;
  if (scroll < ch[0].start) {
    const intro = triggers.intro;
    if (!intro) return 0;
    return -1 + clamp((scroll - intro.start) / Math.max(1, intro.end - intro.start), 0, 1);
  }
  for (let i = ch.length - 1; i >= 0; i--) {
    const st = ch[i];
    if (scroll >= st.start) {
      const span = Math.max(1, st.end - st.start);
      return Math.min(i + clamp((scroll - st.start) / span, 0, 1), CHAPTER_COUNT - 1e-4);
    }
  }
  return 0;
}

function publish(scroll: number) {
  const cf = computeCf(scroll);
  // Chapter 6's document is opaque from 46 lvh down, so the stage can stop drawing.
  const six = triggers.chapters[CHAPTER_COUNT - 1];
  setStageCovered(!!six && scroll > six.start + window.innerHeight * 0.55);
  if (cf !== transient.cf) {
    transient.cf = cf;
    wake();
  }
  const chapter = (cf < 0 ? 1 : Math.min(CHAPTER_COUNT, Math.floor(cf) + 1)) as ChapterIndex;
  if (chapter !== transient.chapter) {
    transient.chapter = chapter;
  }
  // Store write is a no-op when unchanged (see setActiveChapter), so React only
  // re-renders on chapter and scene boundaries — never per scroll event.
  useExperienceStore.getState().setActiveChapter(chapter, sceneAt(cf));
  // Normally built while the visitor reads Chapter 1; a jump ahead cannot wait for that.
  if (cf > 1) useExperienceStore.getState().buildEngine();
}

/** Smooth jump used by the chapter rail (never by product selection). */
export function scrollToChapter(n: ChapterIndex) {
  glideTo(chapterOffset(n) + (n === 1 ? 0 : 2));
}

/** Smooth jump to a chapter coordinate inside the story (scene tabs). */
export function scrollToCf(cf: number) {
  const n = Math.min(CHAPTER_COUNT, Math.floor(cf) + 1) as ChapterIndex;
  const st = triggers.chapters[n - 1];
  if (st) glideTo(st.start + (cf - (n - 1)) * (st.end - st.start));
}

/**
 * Every animated scroll goes through this one GSAP tween, so a product click can
 * cancel it. (Native `behavior: 'smooth'` cannot be cancelled reliably.)
 */
function glideTo(top: number) {
  releasePin();
  if (useExperienceStore.getState().reducedMotion) {
    window.scrollTo({ top, behavior: 'instant' });
    return;
  }
  gsap.to(window, { scrollTo: { y: top, autoKill: true }, duration: 1.2, ease: 'power2.inOut' });
}

/**
 * Momentum left over from before a product click (wheel or touch inertia) can keep
 * moving the page after the reset. Hold the Chapter 1 position until that momentum
 * ends or the user deliberately scrolls again.
 */
const PIN_MS = 450;
let releasePin: () => void = () => undefined;

function pinScroll(top: number) {
  releasePin();
  const hold = () => {
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' });
  };
  const intents = ['touchstart', 'keydown', 'pointerdown'] as const;
  const timer = setTimeout(() => releasePin(), PIN_MS);
  releasePin = () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', hold);
    intents.forEach((t) => window.removeEventListener(t, releasePin));
    releasePin = () => undefined;
  };
  const release = releasePin;
  window.addEventListener('scroll', hold, { passive: true });
  intents.forEach((t) => window.addEventListener(t, release, { passive: true }));
}

/**
 * Hard reset to the exact start of Chapter 1. Called after React has committed
 * the newly selected product's DOM (layout effect), so measurements are fresh.
 */
export function resetToChapterOne() {
  // 1. Abort any in-flight chapter-rail scroll tween so it cannot drag us away.
  gsap.killTweensOf(window);
  // 2. Re-measure every trigger against the new product's DOM.
  ScrollTrigger.refresh();
  // 3. Jump — no smooth scrolling, no scrub carry-over.
  const top = chapterOffset(1);
  window.scrollTo({ top, behavior: 'instant' });
  // 4. Make ScrollTrigger read the new position synchronously.
  ScrollTrigger.update();
  // 5. Pin the transient state exactly to Chapter 1's start (sub-pixel rounding
  //    of scrollTo must never leave us at cf = 0.0003 or in the intro).
  publish(top);
  transient.cf = 0;
  transient.chapter = 1;
  useExperienceStore.getState().setActiveChapter(1);
  // 6. Cancel out leftover scroll momentum.
  pinScroll(top);
}

/** Top of a brand's landing screen, with the same hard cut as a product click. */
function openIntro() {
  gsap.killTweensOf(window);
  ScrollTrigger.refresh();
  window.scrollTo({ top: 0, behavior: 'instant' });
  ScrollTrigger.update();
  publish(0);
  pinScroll(0);
}

const open = () => (useExperienceStore.getState().openAt === 'chapter' ? resetToChapterOne() : openIntro());

export function ScrollController() {
  const resetToken = useExperienceStore((s) => s.resetToken);
  // Token-compare (not a "first run" flag) so StrictMode's double effect run in
  // development can never trigger a spurious jump on initial load.
  const handledToken = useRef(resetToken);

  // Build triggers once.
  useLayoutEffect(() => {
    // Mobile: don't refresh on address-bar show/hide (vh jitter); sections use lvh.
    ScrollTrigger.config({ ignoreMobileResize: true });

    const ctx = gsap.context(() => {
      triggers.intro = ScrollTrigger.create({ trigger: '#intro', start: 'top top', end: 'bottom top' });
      triggers.chapters = Array.from({ length: CHAPTER_COUNT }, (_, i) =>
        ScrollTrigger.create({
          trigger: `#${chapterId((i + 1) as ChapterIndex)}`,
          start: 'top top',
          end: i === CHAPTER_COUNT - 1 ? 'bottom bottom' : 'bottom top',
        }),
      );
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => publish(self.scroll()),
      });
    });

    // Chapter 6 is laid out in idle time, and its table wraps differently on every screen.
    const resize = new ResizeObserver(() => ScrollTrigger.refresh(true)); // true: not while scrolling
    resize.observe(document.getElementById(chapterId(6))!);

    const onRefresh = () => publish(window.scrollY);
    ScrollTrigger.addEventListener('refresh', onRefresh);
    open();

    return () => {
      releasePin();
      resize.disconnect();
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      ctx.revert();
      triggers.intro = null;
      triggers.chapters = [];
    };
  }, []);

  // CORE UX RULE — every product selection lands on Chapter 1.
  useLayoutEffect(() => {
    if (resetToken === handledToken.current) return;
    handledToken.current = resetToken;
    open();
  }, [resetToken]);

  // Pointer parallax feed for the camera (canvas itself ignores pointer events).
  useLayoutEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return; // a scrolling finger is not a hover
      transient.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      transient.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
      if (!useExperienceStore.getState().reducedMotion) wake();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  return null;
}
