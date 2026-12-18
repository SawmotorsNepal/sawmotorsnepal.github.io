import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cached, smoothLine, surface, type V3 } from '../../parts/geometry';
import type { TractorModelId } from '../../../../data/tractors';
import type { Layout } from './tractorLayout';

/**
 * Sheet metal of the hood as a curved surface: crowned on top, flat at the sides where the
 * graphics sit, round at the nose. Each line gives a height (times body size `q`) over the
 * length, from the nose (0) to the dashboard (1).
 */
interface HoodLines {
  top: (u: number) => number;
  /** Where the flat side ends and the crown begins. */
  fold: (u: number) => number;
  bottom: (u: number) => number;
  /** Last station, just behind the dashboard. */
  end: number;
}

const BLUE: HoodLines = {
  top: smoothLine([[0, 1.284], [0.018, 1.31], [0.07, 1.338], [0.24, 1.388], [0.42, 1.421], [0.6, 1.431], [0.74, 1.428], [0.8, 1.434], [0.85, 1.474], [0.9, 1.513], [0.95, 1.507], [1, 1.462], [1.03, 1.39], [1.045, 1.27]]),
  fold: smoothLine([[0, 1.262], [0.02, 1.281], [0.145, 1.302], [0.3, 1.337], [0.45, 1.354], [0.6, 1.362], [0.75, 1.367], [0.85, 1.376], [0.93, 1.402], [0.985, 1.408], [1.03, 1.35], [1.045, 1.25]]),
  bottom: smoothLine([[0, 0.8], [0.19, 0.8], [0.235, 0.812], [0.28, 0.852], [0.33, 0.918], [0.38, 0.98], [0.45, 1.036], [0.52, 1.062], [0.6, 1.07], [0.8, 1.066], [0.97, 1.055], [1.02, 1.086], [1.045, 1.19]]),
  end: 1.045,
};

/** VEER 3000: higher nose, the side runs down to a deep chin. */
const ORANGE: HoodLines = {
  top: smoothLine([[0, 1.262], [0.02, 1.3], [0.08, 1.336], [0.3, 1.392], [0.55, 1.428], [0.75, 1.456], [0.9, 1.5], [0.97, 1.487], [1.02, 1.42], [1.04, 1.28]]),
  fold: smoothLine([[0, 1.235], [0.02, 1.262], [0.3, 1.325], [0.55, 1.356], [0.75, 1.376], [0.9, 1.4], [0.98, 1.385], [1.02, 1.34], [1.04, 1.25]]),
  bottom: smoothLine([[0, 0.8], [0.16, 0.8], [0.2, 0.812], [0.25, 0.86], [0.31, 0.94], [0.4, 1.0], [0.5, 1.012], [0.7, 0.985], [0.9, 0.965], [1, 0.975], [1.04, 1.06]]),
  end: 1.04,
};

/** DI 305 NG and DI 854 NG, measured in their leaflet photos: a higher cowl than on the larger models. */
const OWN: Partial<Record<TractorModelId, HoodLines>> = {
  di305: {
    top: smoothLine([[0, 1.29], [0.018, 1.316], [0.07, 1.346], [0.139, 1.38], [0.246, 1.418], [0.353, 1.436], [0.46, 1.443], [0.568, 1.448], [0.676, 1.452], [0.76, 1.462], [0.83, 1.5], [0.906, 1.55], [0.96, 1.566], [1, 1.556], [1.03, 1.5], [1.045, 1.38]]),
    fold: smoothLine([[0, 1.262], [0.02, 1.268], [0.081, 1.27], [0.141, 1.297], [0.248, 1.33], [0.354, 1.3465], [0.495, 1.354], [0.6, 1.352], [0.718, 1.354], [0.813, 1.375], [0.919, 1.429], [0.985, 1.45], [1.03, 1.4], [1.045, 1.3]]),
    bottom: smoothLine([[0, 0.766], [0.2, 0.766], [0.26, 0.778], [0.311, 0.807], [0.354, 0.862], [0.396, 0.922], [0.453, 0.994], [0.5, 1.036], [0.566, 1.063], [0.622, 1.069], [0.8, 1.069], [0.95, 1.064], [1.01, 1.09], [1.045, 1.2]]),
    end: 1.045,
  },
  di854: {
    top: smoothLine([[0, 1.33], [0.018, 1.357], [0.07, 1.4], [0.13, 1.438], [0.23, 1.474], [0.33, 1.49], [0.44, 1.498], [0.54, 1.502], [0.65, 1.506], [0.74, 1.51], [0.8, 1.54], [0.88, 1.586], [0.94, 1.604], [0.99, 1.596], [1.03, 1.54], [1.045, 1.42]]),
    fold: smoothLine([[0, 1.3], [0.064, 1.311], [0.141, 1.347], [0.248, 1.385], [0.396, 1.402], [0.566, 1.407], [0.736, 1.398], [0.835, 1.41], [0.919, 1.446], [0.985, 1.486], [1.03, 1.44], [1.045, 1.33]]),
    bottom: smoothLine([[0, 0.784], [0.141, 0.782], [0.2, 0.8], [0.24, 0.832], [0.283, 0.884], [0.332, 0.951], [0.396, 1.02], [0.46, 1.077], [0.523, 1.104], [0.636, 1.109], [0.877, 1.107], [0.95, 1.112], [0.99, 1.143], [1.02, 1.19], [1.045, 1.27]]),
    end: 1.045,
  },
};

/** Distances along the hood: close together at the rounded nose and at the cowl. */
const stations = (length: number, end: number, round: number): number[] => [
  ...Array.from({ length: 9 }, (_, i) => (round * (1 - Math.cos((i / 8) * (Math.PI / 2)))) / length),
  ...Array.from({ length: 52 }, (_, i) => round / length + ((end - round / length) * (i + 1)) / 52),
];

export interface HoodShell {
  /** Painted outside. */
  paint: BufferGeometry;
  /** Dark inside, seen from below and behind the cowl. */
  lining: BufferGeometry;
}

export const hoodLines = (L: Layout): HoodLines => OWN[L.model.id] ?? (L.compact ? ORANGE : BLUE);
/** Part of a geometry's name: which lines it follows. */
export const hoodShape = (L: Layout): string => (OWN[L.model.id] ? L.model.id : String(L.compact));

const noseRound = (L: Layout) => (L.compact ? 0.09 : 0.052) * L.q;

/** Half width at a distance from the nose: a quarter circle first, then straight. */
const halfAt = (L: Layout, s: number) => {
  const r = noseRound(L);
  return s >= r ? L.hood.half : L.hood.half - r + Math.sqrt(Math.max(0, r * r - (r - Math.max(0, s)) ** 2));
};

/** Point on the crown at station `u`; `a` runs from the left edge (0) over the top to the right edge (π). */
export function crownPoint(L: Layout, u: number, a: number, proud = 0): V3 {
  const { hood: H, q } = L;
  const { top, fold } = hoodLines(L);
  const length = H.nose - H.dash;
  const low = fold(u);
  const z = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55;
  return [H.nose - u * length, (low + (top(u) - low) * Math.sin(a) ** 0.6) * q + proud, -(halfAt(L, u * length) + proud) * z];
}

/**
 * Point on the outside of the hood below the fold, for parts that wrap around the nose.
 * `p` is the distance from the middle of the front, along the surface, positive to the right.
 */
export function nosePoint(L: Layout, p: number, y: number, proud = 0): { at: V3; normal: V3 } {
  const r = noseRound(L);
  const flat = L.hood.half - r;
  const s = p < 0 ? -1 : 1;
  const d = Math.abs(p);
  if (d <= flat) return { at: [L.hood.nose + proud, y, p], normal: [1, 0, 0] };
  const a = Math.min((d - flat) / r, Math.PI / 2);
  const beyond = Math.max(0, d - flat - (r * Math.PI) / 2);
  const nx = Math.cos(a);
  const nz = Math.sin(a);
  return { at: [L.hood.nose - r + (r + proud) * nx - beyond, y, s * (flat + (r + proud) * nz)], normal: [nx, 0, s * nz] };
}

/** Distance along the surface (see `nosePoint`) of the station `u` on the flat side. */
export const sideDistance = (L: Layout, u: number) => L.hood.half - noseRound(L) + (noseRound(L) * Math.PI) / 2 + u * (L.hood.nose - L.hood.dash) - noseRound(L);

export function hoodShell(L: Layout): HoodShell {
  const { hood: H, q } = L;
  const lines = hoodLines(L);
  const length = H.nose - H.dash;
  const key = `${hoodShape(L)}:${H.nose.toFixed(4)}:${H.dash.toFixed(4)}:${H.half}:${q}`;
  const us = stations(length, lines.end, noseRound(L));
  const n = us.length - 1;
  const x = (i: number) => H.nose - us[i] * length;
  const half = (i: number) => halfAt(L, us[i] * length);
  const across = 30;
  const crown = (i: number, j: number): V3 => crownPoint(L, us[i], (j / across) * Math.PI);
  const edge = 0.012;
  const paint = cached(`hood-paint:${key}`, () => {
    const parts = [surface(n, across, crown)];
    for (const s of [1, -1] as const) {
      const rows = 8;
      // From the fold down to a small return at the lower edge
      const at = (i: number, j: number): V3 => {
        const top = lines.fold(us[i]) * q;
        const low = lines.bottom(us[i]) * q;
        if (j === rows) return [x(i), low, s * (half(i) - edge)];
        return [x(i), top + ((low + edge - top) * j) / (rows - 1), s * half(i)];
      };
      parts.push(surface(n, rows, s > 0 ? at : (i, j) => at(i, rows - j)));
    }
    // Flat front, from the chin up to the crown
    parts.push(
      surface(2, across, (i, j) => {
        const [, y, z] = crown(0, j);
        const low = lines.bottom(0) * q;
        return [H.nose, low + ((y - low) * i) / 2, z];
      }),
    );
    return mergeGeometries(parts)!;
  });
  const lining = cached(`hood-lining:${key}`, () => {
    const inner = 0.02;
    return mergeGeometries([
      surface(n, 1, (i, j) => [x(i), lines.bottom(us[i]) * q + 0.002, (j ? -1 : 1) * (half(i) - edge)]),
      surface(6, across, (i, j) => {
        const [cx, cy, cz] = crown(n, across - j);
        const low = lines.bottom(us[n]) * q;
        return [cx + inner * 0.2, low + ((cy - low) * i) / 6, cz];
      }),
    ])!;
  });
  return { paint, lining };
}
