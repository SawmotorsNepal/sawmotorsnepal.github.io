import { useEffect, useRef } from 'react';
import { whenIdle } from '../../lib/idle';
import { useExperienceStore } from '../../store/useExperienceStore';
import { loop, still } from './assets';

interface Props {
  /** Name of the still and of the loop in assets/home (see canvas/studio/ClipRecorder.tsx). */
  name: string;
  width: number;
  height: number;
  className?: string;
  /** Part of the first screen: the loop is fetched once the page is at rest. */
  first?: boolean;
}

/**
 * A machine at work. The still is part of the page; the loop begins with the same picture and
 * lies on top of it once it plays. Loops further down are fetched when the reader comes near,
 * and only the ones on screen run.
 */
export function LoopPicture({ name, width, height, className = '', first = false }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useExperienceStore((s) => s.reducedMotion);
  const picture = still(name);
  const clip = loop(name);

  useEffect(() => {
    const el = video.current;
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!el || !clip || reduced || saving) return;
    // Browsers only start silent films by themselves, and finished HTML loses this mark.
    el.muted = true;

    let visible = false;
    const start = () => {
      // A phone that saves its battery waits for a touch.
      if (visible) el.play().catch(() => window.addEventListener('touchend', start, { once: true, passive: true }));
    };
    // Watching starts together with the file: a play() before that would leave the video waiting for good.
    const view = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else el.pause();
    });
    const load = () => {
      // Phones get the smaller film where there is one.
      const small = loop(`${name}-small`);
      el.src = small && matchMedia('(max-width: 640px)').matches ? small : clip;
      view.observe(el);
    };
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        load();
      },
      { rootMargin: '80% 0px' },
    );
    const stop = first ? whenIdle([load]) : () => near.disconnect();
    if (!first) near.observe(el);

    const onPlaying = () => (el.dataset.on = '');
    el.addEventListener('playing', onPlaying);
    return () => {
      visible = false;
      stop();
      view.disconnect();
      el.pause();
      window.removeEventListener('touchend', start);
      el.removeEventListener('playing', onPlaying);
    };
  }, [name, clip, reduced, first]);

  if (!picture) return null;
  return (
    <span className={`loop ${className}`}>
      <img src={picture} alt="" width={width} height={height} decoding="async" {...(first ? { fetchPriority: 'high' } : { loading: 'lazy' })} />
      {clip && <video ref={video} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} disablePictureInPicture controlsList="nodownload noremoteplayback noplaybackrate" />}
    </span>
  );
}
