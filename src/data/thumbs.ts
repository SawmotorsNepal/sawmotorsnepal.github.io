import { pathOf, type Route } from './routes';

/** Cut-out pictures of the machines, 264 × 176, recorded with <ClipRecorder> (`#record:thumb`). */
const files = import.meta.glob<string>('../assets/thumbs/*.webp', { eager: true, query: '?url', import: 'default' });

/** Small picture of a machine's page. */
export const thumbOf = (r: Route): string | undefined => files[`../assets/thumbs/thumb-${pathOf(r).split('/').filter(Boolean).join('-')}.webp`];
