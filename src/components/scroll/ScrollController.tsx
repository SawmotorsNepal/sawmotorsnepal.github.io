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
import { sceneAt, SCENES, type Scene } from '../../data/engineScenes';
import { layout, measureLayout } from '../../lib/layout';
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

const topOf = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

/** Scroll offset (px) at which chapter `n` begins — cf === n − 1 exactly. */
export function chapterOffset(n: ChapterIndex): number {
  const st = triggers.chapters[n - 1];
  if (st && !layout.reading) return st.start;
  const el = document.getElementById(chapterId(n));
  return el ? topOf(el) - layout.rest : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Reading layout (phones, portrait tablets): the text sets the pace
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Scroll positions and the chapter coordinates that belong to them, in order; in between the
 * coordinate runs evenly. A chapter is as long as its text, so the machine always does what
 * the reader is reading about. While the next heading travels from the lower edge of the
 * screen to the middle of the text, the stage changes over to its scene.
 */
let stops: { y: number; cf: number }[] = [];
/** The text has changed its length since the last measurement. */
let stale = true;
/** From here on Chapter 6 covers the whole stage. */
let coveredFrom = Infinity;
/** Lines on the text area, as shares of its height: a heading appears, and its scene is on. */
const ENTER = 0.92;
const READ = 0.5;

function measureStops() {
  stale = false;
  const { rest, height, bar } = layout;
  const line = (share: number) => rest + (height - rest) * share;
  const next: typeof stops = [{ y: 0, cf: -1 }];
  /** The last scene of a chapter plays until the next one takes over. */
  let end = 0;
  for (const [i, el] of document.querySelectorAll<HTMLElement>('.chapter > .panel').entries()) {
    const top = topOf(el);
    const from = Number(el.dataset.from);
    if (i === 0) next.push({ y: top - rest, cf: 0 });
    else next.push({ y: top - line(ENTER), cf: end }, { y: top - line(READ), cf: from });
    end = el.dataset.chapter === '5' ? 4.95 : Number(el.dataset.to);
  }
  const six = document.getElementById(chapterId(6));
  if (!six) return;
  const top = topOf(six);
  coveredFrom = top - bar;
  next.push({ y: top - line(ENTER), cf: end }, { y: top - rest, cf: 5 }, { y: top + six.offsetHeight - window.innerHeight, cf: CHAPTER_COUNT - 1e-4 });
  for (let i = 1; i < next.length; i++) next[i].y = Math.max(next[i].y, next[i - 1].y + 1);
  stops = next;
}

/** Even course between the stops around `value`, in either direction. */
function along(value: number, from: 'y' | 'cf', to: 'y' | 'cf'): number {
  const last = stops.length - 1;
  if (last < 1) return 0;
  let i = 1;
  while (i < last && value > stops[i][from]) i++;
  const a = stops[i - 1];
  const b = stops[i];
  return a[to] + (b[to] - a[to]) * clamp((value - a[from]) / (b[from] - a[from] || 1), 0, 1);
}

function readingCf(scroll: number): number {
  // The browser may round a position to whole pixels; Chapter 1 still starts at exactly 0.
  return stops.length > 1 && Math.abs(scroll - stops[1].y) < 1.5 ? 0 : along(scroll, 'y', 'cf');
}

// ─────────────────────────────────────────────────────────────────────────────
// Panels beside the machine: five sections of fixed length
// ─────────────────────────────────────────────────────────────────────────────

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

/** Scroll position of a chapter coordinate. */
function placeOf(cf: number): number {
  if (layout.reading) {
    if (stale) measureStops();
    return along(cf, 'cf', 'y');
  }
  if (cf < 0) return (cf + 1) * (triggers.intro?.end ?? 0);
  const st = triggers.chapters[Math.min(CHAPTER_COUNT, Math.floor(cf) + 1) - 1];
  return st ? st.start + (cf - Math.floor(cf)) * (st.end - st.start) : 0;
}

// ─────────────────────────────────────────────────────────────────────────────

function publish(scroll: number) {
  if (layout.reading && stale) measureStops();
  const cf = layout.reading ? readingCf(scroll) : computeCf(scroll);
  // Beside the machine, Chapter 6's document is opaque from 46 lvh down, so the stage can stop drawing.
  const six = triggers.chapters[CHAPTER_COUNT - 1];
  setStageCovered(layout.reading ? scroll >= coveredFrom : !!six && scroll > six.start + window.innerHeight * 0.55);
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
  // Two pixels past the line, so that rounding never leaves the story in the chapter before.
  glideTo(chapterOffset(n) + (n === 1 ? 0 : 2));
}

/** Smooth jump to a scene of Chapter 2 (scene tabs). */
export function scrollToScene(id: Scene) {
  const panel = document.querySelector(`.panel[data-scene='${id}']`);
  if (layout.reading && panel) {
    glideTo(topOf(panel) - layout.rest);
    return;
  }
  const [from, to] = SCENES[id].window;
  glideTo(placeOf(id === 'hydraulics' ? from + 0.03 : from + (to - from) * 0.45));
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
 * ends or the user deliberately scrolls again. A flick of the finger runs on for longer
 * than a wheel, so it is held for as long as it pulls.
 */
const PIN_MS = 450;
const PIN_MAX_MS = 2500;
let releasePin: () => void = () => undefined;

function pinScroll(top: number) {
  releasePin();
  const since = performance.now();
  let wheel = false;
  let timer = setTimeout(() => releasePin(), PIN_MS);
  const hold = () => {
    if (Math.abs(window.scrollY - top) <= 1) return;
    window.scrollTo({ top, behavior: 'instant' });
    if (wheel || performance.now() - since > PIN_MAX_MS) return;
    clearTimeout(timer);
    timer = setTimeout(() => releasePin(), PIN_MS);
  };
  const onWheel = () => (wheel = true);
  const intents = ['touchstart', 'keydown', 'pointerdown'] as const;
  const release = () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', hold);
    window.removeEventListener('wheel', onWheel);
    intents.forEach((t) => window.removeEventListener(t, release));
    releasePin = () => undefined;
  };
  releasePin = release;
  window.addEventListener('scroll', hold, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: true });
  intents.forEach((t) => window.addEventListener(t, release, { passive: true }));
}

/** Measure everything against the DOM as it stands now. */
function measure() {
  measureLayout();
  stale = true;
  ScrollTrigger.refresh();
}

/**
 * Hard reset to the exact start of Chapter 1. Called after React has committed
 * the newly selected product's DOM (layout effect), so measurements are fresh.
 */
export function resetToChapterOne() {
  // 1. Abort any in-flight chapter-rail scroll tween so it cannot drag us away.
  gsap.killTweensOf(window);
  // 2. Re-measure every trigger against the new product's DOM.
  measure();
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
  measure();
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
        onUpdate: (self) => layout.reading || publish(self.scroll()),
      });
    });

    // Text that scrolls can change its length at any time, so the reading layout listens by itself.
    const onScroll = () => layout.reading && publish(window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });

    // A turned phone or tablet gets another layout. It stays at the same place in the story.
    const onResize = () => {
      const { cf } = transient;
      const before = layout.reading;
      const changed = measureLayout();
      stale = true;
      wake();
      if (!changed || !(before || layout.reading)) return;
      if (!layout.reading) ScrollTrigger.refresh();
      window.scrollTo({ top: placeOf(cf), behavior: 'instant' });
      publish(window.scrollY);
    };
    window.addEventListener('resize', onResize);

    // Chapter 6 is laid out in idle time, and its table wraps differently on every screen.
    const resize = new ResizeObserver(() => {
      stale = true;
      if (layout.reading) publish(window.scrollY);
      else ScrollTrigger.refresh(true); // true: not while scrolling
    });
    document.querySelectorAll('.chapter, .chapter-six').forEach((el) => resize.observe(el));

    const onRefresh = () => publish(window.scrollY);
    ScrollTrigger.addEventListener('refresh', onRefresh);
    open();

    return () => {
      releasePin();
      resize.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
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
