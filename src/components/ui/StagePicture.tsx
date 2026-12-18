import type { CSSProperties } from 'react';
import shapes from '../../assets/stage/shapes.json';
import { pathOf } from '../../data/routes';
import { modelOnStage, useExperienceStore, type ExperienceState } from '../../store/useExperienceStore';
import { READING_QUERY } from '../../lib/layout';

/** Pictures of every machine at the start of Chapter 1, recorded with <ClipRecorder> (`#record:stage`). */
const files = import.meta.glob<string>('../../assets/stage/*.webp', { eager: true, query: '?url', import: 'default' });

type OnStage = Pick<ExperienceState, 'activeProduct' | 'crane' | 'tractor'>;
/** Name of the picture: "stage-ace-di-350-ng". */
const nameOf = (s: OnStage) => `stage-${pathOf({ page: 'product', id: s.activeProduct, model: modelOnStage(s) }).split('/').filter(Boolean).join('-')}`;

/** Picture of the machine on stage. */
export const stagePicture = (s: OnStage): string | undefined => files[`../../assets/stage/${nameOf(s)}.webp`];

const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/**
 * Reading layout: the stage shows a picture of the machine from the first moment, with the
 * same camera as the live one, which takes its place once it has its paint. `--shape` is the
 * width of the machine divided by its height; with it the styles work out the size at which the
 * live one will stand there. Other screens do not fetch it, unless the 3D stage cannot run on
 * this device (`always`): then the picture stays, on every screen.
 */
export function StagePicture({ always }: { always: boolean }) {
  const src = useExperienceStore(stagePicture);
  const shape = useExperienceStore((s) => (shapes as Record<string, number>)[nameOf(s)]);
  if (!src) return null;
  return (
    <picture className="stage-picture" style={{ '--shape': shape } as CSSProperties}>
      <source media={always ? undefined : READING_QUERY} srcSet={src} />
      <img src={NOTHING} alt="" width={1280} height={900} decoding="async" fetchPriority="high" draggable={false} />
    </picture>
  );
}
