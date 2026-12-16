/** Stills and loops recorded with <ClipRecorder> (see canvas/studio). */
const files = import.meta.glob<string>('../../assets/home/*.{webp,mp4}', { eager: true, query: '?url', import: 'default' });

const url = (name: string): string | undefined => files[`../../assets/home/${name}`];
export const still = (clip: string) => url(`${clip}.webp`);
export const loop = (clip: string) => url(`${clip}.mp4`);
