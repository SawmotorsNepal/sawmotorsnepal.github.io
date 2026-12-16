/**
 * The studio's reflections as a picture: `src/assets/studio-lights.webp` holds the prefiltered
 * environment map (PMREM) of <StudioLights>. Computing it in the browser blocks the page for
 * most of a second on a small laptop, the picture is unpacked in a few milliseconds.
 *
 * Level 0 (mirror) fills the first column, the rougher levels share the second one; every
 * level is a strip of six cube faces. Colours are stored as (value / max) ^ (1 / 2.2).
 */
export const STUDIO_SIZE = 256;
export const STUDIO_LEVELS = 6;
/** Brightest light strip in the studio. */
export const STUDIO_MAX = 5;
export const ATLAS = { width: STUDIO_SIZE * 1.5, height: STUDIO_SIZE * 6 } as const;

/** Position of one cube face of one roughness level. */
export function tile(level: number, face: number): { x: number; y: number; size: number } {
  const size = STUDIO_SIZE >> level;
  return level === 0 ? { x: 0, y: face * size, size } : { x: STUDIO_SIZE, y: ATLAS.height * (1 - 2 ** (1 - level)) + face * size, size };
}
