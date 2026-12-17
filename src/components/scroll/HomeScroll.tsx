import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { STORY } from '../../data/homeStory';
import { sceneAt } from '../../data/engineScenes';
import { layOut, whenIdle } from '../../lib/idle';
import { measureLayout } from '../../lib/layout';
import { returnTo } from '../../lib/navigate';
import { play, setStageCovered, stage, wake } from '../../lib/stage';
import { clamp, lerp } from '../../lib/tracks';
import { transient, useExperienceStore } from '../../store/useExperienceStore';

gsap.registerPlugin(ScrollTrigger);

/**
 * Front page scroll. Each scene of the story plays a stretch of its machine's own chapters:
 * the scroll position becomes the chapter coordinate `cf`, and rigs, camera and shaders
 * follow it as they do on the machine pages. Joints that a scene leads itself follow `play`.
 * The machine changes while the band between two scenes covers the whole screen.
 */
export function HomeScroll() {
  useLayoutEffect(() => {
    ScrollTrigger.config({ ignoreMobileResize: true });
    // The camera needs the height that can be seen (freeArea.ts).
    measureLayout();
    const onResize = () => {
      measureLayout();
      wake();
    };
    window.addEventListener('resize', onResize);
    const root = document.querySelector<HTMLElement>('.home')!;
    const bar = document.getElementById('home-bar');
    const scenes: ScrollTrigger[] = [];
    let current = -1;

    const publish = (scroll: number) => {
      const H = window.innerHeight;
      bar?.classList.toggle('is-shown', scroll > H * 0.8);
      // The scene on stage: the last one whose band has passed the middle of the screen.
      let i = 0;
      scenes.forEach((st, k) => {
        const opener = STORY[k].word ? (st.trigger!.previousElementSibling as HTMLElement).offsetHeight : 0;
        if (scroll + H / 2 >= st.start - opener / 2) i = k;
      });
      const st = scenes[i];
      if (!st) return;
      const visible = scroll + H > scenes[0].start && scroll < scenes[scenes.length - 1].end;
      const uncovered = visible && scenes.some((s) => scroll + H > s.start && scroll < s.end);
      const part = STORY[i].stage;
      // From the moment the scene begins to show until the next band has covered it
      const p = clamp((scroll - (st.start - H * 0.35)) / Math.max(1, st.end - st.start - H * 0.35), 0, 1);
      if (i !== current) {
        const jump = current >= 0;
        current = i;
        const { reducedMotion, stageMachine } = useExperienceStore.getState();
        stageMachine(part.product, part.model, reducedMotion ? undefined : part.fitted);
        // With reduced motion the scroll still moves the joints, but nothing runs by itself.
        play.joints = reducedMotion ? { ...part.joints, speed: [[0, 0]], sway: [[0, 0]] } : (part.joints ?? {});
        // Cut, not a camera flight: the band hides it.
        if (jump) transient.resetRequested = true;
        root.dataset.playing = STORY[i].id;
      }
      const cf = lerp(part.from, part.to, p);
      stage.cameraCf = part.camera ? lerp(part.camera[0], part.camera[1], p) : null;
      if (cf !== transient.cf || p !== play.at) {
        transient.cf = cf;
        play.at = p;
        wake();
      }
      useExperienceStore.getState().setActiveChapter((Math.min(6, Math.floor(cf) + 1)) as 1 | 2 | 3 | 4 | 5 | 6, sceneAt(cf));
      setStageCovered(!uncovered);
    };

    const ctx = gsap.context(() => {
      // A scene ends when what follows has covered it: its last screen lies under that (see .scene in home.css).
      for (const s of STORY) scenes.push(ScrollTrigger.create({ trigger: `[data-scene="${s.id}"]`, start: 'top top', end: 'bottom bottom' }));
      // The big word of each band drifts across while the band passes.
      for (const el of root.querySelectorAll<HTMLElement>('.curtain')) {
        ScrollTrigger.create({ trigger: el, start: 'top bottom', end: 'bottom top', onUpdate: (self) => el.style.setProperty('--p', self.progress.toFixed(4)) });
      }
      ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => publish(self.scroll()) });
    });
    // The parts below the story are laid out in idle time, or now if the page opens on one of them.
    const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
    const below = [...root.querySelectorAll<HTMLElement>('.after, .company')].map((el) => () => layOut(el));
    const direct = target || returnTo.y > 0;
    if (direct) below.forEach((job) => job());
    const stopLaying = direct ? () => undefined : whenIdle([...below, () => ScrollTrigger.refresh()]);
    const onRefresh = () => publish(window.scrollY);
    ScrollTrigger.addEventListener('refresh', onRefresh);
    ScrollTrigger.refresh();
    // Back from a machine page, or a link to a part of this one.
    if (target && !returnTo.y) target.scrollIntoView();
    else window.scrollTo({ top: returnTo.y, behavior: 'instant' });
    ScrollTrigger.update();
    publish(window.scrollY);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      transient.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      transient.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
      if (!useExperienceStore.getState().reducedMotion) wake();
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // Tab key: the browser brings a link into view without knowing what lies over it there, the
    // bar or the band that rises over a finished scene. The page goes on to where it can be seen.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      // In the next frame the focus has moved and the browser has scrolled.
      requestAnimationFrame(() => {
        const el = document.activeElement;
        if (!el || !root.contains(el)) return;
        const scene = scenes.find((st) => st.trigger!.contains(el));
        if (scene) {
          const last = scene.end - window.innerHeight; // the next band begins to rise
          if (window.scrollY < scene.start || window.scrollY > last) window.scrollTo({ top: (scene.start + last) / 2, behavior: 'instant' });
          return;
        }
        const under = (bar?.offsetHeight ?? 0) + 14 - el.getBoundingClientRect().top;
        if (under > 0) window.scrollBy({ top: -under, behavior: 'instant' });
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stopLaying();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      ctx.revert();
      setStageCovered(false);
    };
  }, []);

  // Clicking the front page's address again (bar logo) is a plain anchor, so nothing else to do.
  return null;
}
