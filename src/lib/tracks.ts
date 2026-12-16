/**
 * Tiny keyframe-track system driven by the continuous chapter coordinate `cf`.
 * Every scroll-driven value (camera, boom luff, shader uniforms…) is a pure function
 * of `cf`, which makes "reset to Chapter 1" trivially exact: cf = 0 ⇒ Chapter 1 state.
 */

export type ScalarTrack = readonly (readonly [at: number, value: number])[];
export type Vec3Track = readonly (readonly [at: number, x: number, y: number, z: number])[];

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Ease-in-out (smoothstep on 0..1). */
export const ease = (t: number) => t * t * (3 - 2 * t);
export const DEG = Math.PI / 180;

/** Frame-rate independent exponential damping factor. */
export const dampFactor = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);

export function sampleScalar(track: ScalarTrack, x: number): number {
  const n = track.length;
  if (x <= track[0][0]) return track[0][1];
  for (let i = 1; i < n; i++) {
    const k1 = track[i];
    if (x <= k1[0]) {
      const k0 = track[i - 1];
      const span = k1[0] - k0[0];
      const t = span > 0 ? (x - k0[0]) / span : 1;
      return k0[1] + (k1[1] - k0[1]) * ease(t);
    }
  }
  return track[n - 1][1];
}

export function sampleVec3(track: Vec3Track, x: number, out: [number, number, number]) {
  const n = track.length;
  if (x <= track[0][0]) {
    out[0] = track[0][1];
    out[1] = track[0][2];
    out[2] = track[0][3];
    return out;
  }
  for (let i = 1; i < n; i++) {
    const k1 = track[i];
    if (x <= k1[0]) {
      const k0 = track[i - 1];
      const span = k1[0] - k0[0];
      const t = ease(span > 0 ? (x - k0[0]) / span : 1);
      out[0] = k0[1] + (k1[1] - k0[1]) * t;
      out[1] = k0[2] + (k1[2] - k0[2]) * t;
      out[2] = k0[3] + (k1[3] - k0[3]) * t;
      return out;
    }
  }
  const k = track[n - 1];
  out[0] = k[1];
  out[1] = k[2];
  out[2] = k[3];
  return out;
}

/** Locate the keyframe segment for `x` in a list sorted by `at`. */
export function segment<T extends { at: number }>(keys: readonly T[], x: number) {
  const n = keys.length;
  if (x <= keys[0].at) return { a: keys[0], b: keys[0], t: 0 };
  for (let i = 1; i < n; i++) {
    if (x <= keys[i].at) {
      const a = keys[i - 1];
      const b = keys[i];
      const span = b.at - a.at;
      return { a, b, t: ease(span > 0 ? (x - a.at) / span : 1) };
    }
  }
  return { a: keys[n - 1], b: keys[n - 1], t: 0 };
}
