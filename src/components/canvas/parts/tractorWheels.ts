import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arcPoints, cached, plate, type Corner } from './geometry';

/**
 * Wheels of the ACE tractors, modelled on the cover photos. Axle along Z, outer face +Z,
 * axle centre at the origin, metres.
 *
 *  - 'lug'  driven wheels (R-1): tall curved bars that run over the shoulder into the sidewall
 *  - 'rib'  front wheels of 2WD tractors (F-2): three ribs and a toothed shoulder
 */
export type AgriTread = 'lug' | 'rib';
/** 'front' = 2WD, 'driven' = front wheel of a 4WD. */
export type AgriWheelKind = 'rear' | 'front' | 'driven';

const TAU = Math.PI * 2;
const strip = (g: BufferGeometry): BufferGeometry => {
  g.deleteAttribute('uv');
  return g;
};
const join = (parts: BufferGeometry[]): BufferGeometry => {
  const merged = mergeGeometries(parts.map(strip), false)!;
  parts.forEach((p) => p.dispose());
  return merged;
};

type Profile = readonly (readonly [radius: number, z: number])[];
/**
 * Surface of revolution from separate profiles: smooth along each one, with a crisp edge
 * between two. Listed towards +Z a profile faces away from the axle, listed inwards it faces +Z.
 */
const turned = (profiles: readonly Profile[], segments = 72): BufferGeometry[] =>
  profiles.map((p) => new LatheGeometry(p.map(([r, z]) => new Vector2(r, z)), segments).rotateX(Math.PI / 2));

// ─────────────────────────────────────────────────────────────────────────────
// Tyre
// ─────────────────────────────────────────────────────────────────────────────

interface Section {
  /** Length of the casing from the crown to the bead. */
  length: number;
  /** Point and outward normal at this distance from the crown, measured along the casing. */
  at(d: number): { r: number; z: number; nr: number; nz: number };
  /** Distance from the crown at which the casing is `z` away from the middle. */
  reach(z: number): number;
}

/** Cross-section of the casing, without its bars: rounded crown, soft shoulder, bulging side. */
function section(C: number, hw: number, rim: number): Section {
  const H = C - rim;
  const half = [
    [0.4, C - H * 0.016],
    [0.7, C - H * 0.07],
    [0.88, C - H * 0.165],
    [0.97, C - H * 0.33],
    [1, C - H * 0.52],
    [0.975, rim + H * 0.27],
    [0.9, rim + H * 0.09],
    [0.84, rim],
  ] as const;
  const points = [...[...half].reverse().map(([z, r]) => new Vector3(r, -z * hw)), new Vector3(C, 0), ...half.map(([z, r]) => new Vector3(r, z * hw))];
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  const n = 120;
  const table = curve.getSpacedPoints(n * 2).slice(n);
  const length = curve.getLength() / 2;
  const point = (d: number) => {
    const t = Math.min(n - 1e-6, (Math.abs(d) / length) * n);
    const i = Math.floor(t);
    const f = t - i;
    const a = table[i];
    const b = table[i + 1];
    const dr = b.x - a.x;
    const dz = b.y - a.y;
    const l = Math.hypot(dr, dz) || 1;
    const side = d < 0 ? -1 : 1;
    return { r: a.x + dr * f, z: side * (a.y + dz * f), nr: dz / l, nz: (side * -dr) / l };
  };
  return {
    length,
    at: point,
    reach: (z) => {
      let i = 0;
      while (i < n && table[i].y < z) i++;
      return (i / n) * length;
    },
  };
}

interface BarShape {
  /** Along the casing: where the bar starts, where its full height ends, and where it has run out. */
  from: number;
  shoulder: number;
  to: number;
  /** Angle about the axle at a distance from the crown. */
  angle(d: number): number;
  /** Half width of the top and of the foot, and the height, at a distance from the crown. */
  top(d: number): number;
  foot(d: number): number;
  height(d: number): number;
  steps: number;
}

/** One bar or tooth, laid over the casing on the side `s`. Smooth along its length, sharp across. */
function bar(casing: Section, shape: BarShape, s: 1 | -1): BufferGeometry {
  const { steps } = shape;
  const rows: Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const d = shape.from + ((shape.to - shape.from) * i) / steps;
    const { r, z, nr, nz } = casing.at(d);
    // Over the shoulder the bar leans outwards less than the casing does.
    const lean = Math.hypot(nr, nz * 0.5) || 1;
    const h = shape.height(d);
    const top = shape.top(d);
    const foot = Math.max(shape.foot(d), top + 0.001);
    const edge = top + (foot - top) * 0.22;
    const a = shape.angle(d);
    const at = (off: number, up: number) => {
      const radius = r + (nr / lean) * up;
      const angle = a + off / radius;
      return new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), s * (z + ((nz * 0.5) / lean) * up));
    };
    rows.push([at(-foot, -0.006), at(-edge, h * 0.84), at(-top, h), at(top, h), at(edge, h * 0.84), at(foot, -0.006)]);
  }
  const position: number[] = [];
  const index: number[] = [];
  const across = rows[0].length;
  const tri = (a: number, b: number, c: number) => index.push(a, ...(s > 0 ? [b, c] : [c, b]));
  for (let k = 0; k < across - 1; k++) {
    const base = position.length / 3;
    for (const row of rows) position.push(...row[k].toArray(), ...row[k + 1].toArray());
    for (let i = 0; i < steps; i++) {
      const o = base + i * 2;
      tri(o, o + 1, o + 2);
      tri(o + 1, o + 3, o + 2);
    }
  }
  // Blunt nose; the other end runs out flush with the sidewall.
  const base = position.length / 3;
  for (const p of rows[0]) position.push(...p.toArray());
  for (let k = 1; k < across - 1; k++) tri(base, base + k + 1, base + k);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));

/**
 * Tyre with its tread. The noses of the bars touch the ground first, so the pattern has a
 * direction: `forward` is +1 for a wheel that rolls clockwise seen from its outer face (the
 * right side of the tractor) and −1 for the other side.
 */
export function agriTyre(diameter: number, width: number, rimRatio: number, tread: AgriTread, forward: 1 | -1): BufferGeometry {
  return cached(`agri-tyre:${diameter}:${width}:${rimRatio}:${tread}:${forward}`, () => {
    const R = diameter / 2;
    const hw = width / 2;
    const rim = R * rimRatio;
    const depth = tread === 'lug' ? 0.016 + R * 0.034 : 0.009 + R * 0.02;
    const C = R - depth;
    const casing = section(C, hw, rim);

    // Casing from bead to bead. Two fine rings and the rim protector stand proud of each side.
    const side = casing.reach(hw * 0.97);
    const rings = ([[0.4, 0.0022, 0.0014], [0.45, 0.0022, 0.0014], [0.84, 0.007, 0.004]] as const).map(([t, half, up]) => ({ d: mix(side, casing.length, t), half, up }));
    const line: { d: number; up: number }[] = [];
    for (let i = -26; i <= 26; i++) {
      const d = (casing.length * i) / 26;
      if (!rings.some((q) => Math.abs(Math.abs(d) - q.d) < q.half * 2.4)) line.push({ d, up: 0 });
    }
    for (const q of rings) for (const s of [-1, 1]) for (const [o, up] of [[-2.2, 0], [-1, q.up], [1, q.up], [2.2, 0]] as const) line.push({ d: s * (q.d + o * q.half), up });
    line.sort((p, q) => p.d - q.d);
    const profile = line.map(({ d, up }): readonly [number, number] => {
      const p = casing.at(d);
      return [p.r + p.nr * up, p.z + p.nz * up];
    });
    const parts: BufferGeometry[] = turned([profile], 84);

    const shoulder = casing.reach(hw * 0.9);
    if (tread === 'lug') {
      // Even, so that a tyre looks the same after half a turn: the front page's loops close on it.
      const count = 2 * Math.round((Math.PI * diameter) / (0.09 + 0.078 * diameter) / 2);
      const pitch = (Math.PI * diameter) / count;
      const from = -hw * 0.14;
      const to = shoulder + (casing.length - shoulder) * 0.26;
      const sweep = (hw * 1.02) / R;
      for (let i = 0; i < count; i++) {
        for (const s of [1, -1] as const) {
          const start = ((i + (s > 0 ? 0.5 : 0)) / count) * TAU;
          parts.push(
            bar(
              casing,
              {
                from,
                shoulder,
                to,
                steps: 13,
                // About 45° in the middle, flatter towards the shoulder, straight down the side.
                angle: (d) => {
                  const t = Math.min(1, d / shoulder);
                  return start + forward * sweep * (1.18 * t - 0.34 * t * Math.abs(t));
                },
                top: (d) => pitch * mix(0.078, 0.13, (d - from) / (shoulder - from)) * mix(1, 0.72, (d - shoulder) / (to - shoulder)),
                foot: (d) => pitch * mix(0.145, 0.215, (d - from) / (shoulder - from)) * mix(1, 0.8, (d - shoulder) / (to - shoulder)),
                height: (d) => (d <= shoulder ? depth * mix(1, 0.97, d / shoulder) : depth * Math.max(0, 1 - ((d - shoulder) / (to - shoulder)) ** 1.5)),
              },
              s,
            ),
          );
        }
      }
    } else {
      // Three ribs with chamfered edges; the middle one carries the wheel.
      for (const [z, w, up] of [[0, 0.085, 1], [0.235, 0.062, 0.94], [-0.235, 0.062, 0.94]] as const) {
        const { r } = casing.at(casing.reach(Math.abs(z) * width) * Math.sign(z || 1));
        const h = w * width;
        const high = r + depth * up;
        const m = z * width;
        parts.push(...turned([[[r - 0.002, m - h * 1.28], [high - depth * 0.16, m - h]], [[high - depth * 0.16, m - h], [high, m - h * 0.86]], [[high, m - h * 0.86], [high, m + h * 0.86]], [[high, m + h * 0.86], [high - depth * 0.16, m + h]], [[high - depth * 0.16, m + h], [r - 0.002, m + h * 1.28]]], 84));
      }
      const count = Math.round((Math.PI * diameter) / 0.064);
      const pitch = (Math.PI * diameter) / count;
      const from = casing.reach(hw * 0.64);
      const to = shoulder + (casing.length - shoulder) * 0.26;
      for (let i = 0; i < count; i++) {
        for (const s of [1, -1] as const) {
          const start = ((i + (s > 0 ? 0.5 : 0)) / count) * TAU;
          parts.push(
            bar(
              casing,
              {
                from,
                shoulder,
                to,
                steps: 6,
                angle: (d) => start + (forward * (d - from) * 0.28) / R,
                top: (d) => pitch * mix(0.31, 0.24, (d - shoulder) / (to - shoulder)),
                foot: (d) => pitch * mix(0.4, 0.33, (d - shoulder) / (to - shoulder)),
                height: (d) => depth * 0.9 * (d <= shoulder ? 1 : Math.max(0, 1 - ((d - shoulder) / (to - shoulder)) ** 1.6)),
              },
              s,
            ),
          );
        }
      }
    }
    return join(parts);
  });
}

/** Where the lettering on the sidewall lies: between the fine rings and the rim protector. */
export function sidewallBand(diameter: number, width: number, rimRatio: number): { inner: number; outer: number; z: number } {
  const R = diameter / 2;
  const rim = R * rimRatio;
  const H = R * 0.94 - rim;
  return { inner: rim + H * 0.27, outer: rim + H * 0.58, z: width / 2 + 0.0015 };
}

// ─────────────────────────────────────────────────────────────────────────────
// Rim, disc, hub
// ─────────────────────────────────────────────────────────────────────────────

/** Where the disc sits (share of half the width) and how the hub is built. */
const BUILD: Record<AgriWheelKind, { disc: number; corners: number; nuts: number }> = {
  rear: { disc: -0.16, corners: 8, nuts: 8 },
  driven: { disc: 0.06, corners: 6, nuts: 8 },
  front: { disc: 0.16, corners: 0, nuts: 6 },
};

/** Round plate with flattened edges, or a polygon whose corners are bolted to the rim. */
function discOutline(kind: AgriWheelKind, rimR: number): Corner[] {
  const { corners } = BUILD[kind];
  const out: Corner[] = [];
  if (!corners) {
    // Four flats leave slots between disc and rim.
    for (let i = 0; i < 4; i++) out.push(...arcPoints(0, 0, rimR * 0.885, i * 90 + 21, i * 90 + 69, 9));
    return out;
  }
  const step = TAU / corners;
  const ear = kind === 'rear' ? 0.17 : 0.2;
  for (let i = 0; i < corners; i++) {
    const a = i * step;
    const p = (angle: number, r: number, round: number): Corner => [Math.cos(angle) * r, Math.sin(angle) * r, round];
    out.push(p(a - ear, rimR * 0.85, rimR * 0.05), p(a + ear, rimR * 0.85, rimR * 0.05), p(a + step / 2, rimR * 0.72, rimR * 0.3));
  }
  return out;
}

const circle = (r: number, n = 28): Corner[] => arcPoints(0, 0, r, 0, 360 - 360 / n, n - 1);

/** Painted part of the wheel: stepped barrel with rolled lips, and the disc. */
export function agriRim(diameter: number, width: number, rimRatio: number, kind: AgriWheelKind): BufferGeometry {
  return cached(`agri-rim:${diameter}:${width}:${rimRatio}:${kind}`, () => {
    const r = (diameter / 2) * rimRatio;
    const hw = width / 2;
    const { corners, disc } = BUILD[kind];
    const z = disc * hw;
    const lip: Profile = [[1.052, 0.87], [1.06, 0.9], [1.045, 0.925], [1.018, 0.925], [0.995, 0.9], [0.985, 0.86]].map(([a, b]) => [a * r, b * hw] as const);
    const back = (p: Profile): Profile => p.map(([a, b]) => [a, -b] as const).reverse();
    const seat: Profile = [[0.985, 0.86], [0.962, 0.83], [0.955, 0.6]].map(([a, b]) => [a * r, b * hw] as const);
    const step: Profile = [[0.955, 0.6], [0.945, 0.555], [0.905, 0.49], [0.895, 0.44]].map(([a, b]) => [a * r, b * hw] as const);
    const well: Profile = [[0.895 * r, 0.44 * hw], [0.895 * r, -0.44 * hw]];
    const parts = turned([lip, seat, step, well, back(step), back(seat), back(lip)]);

    const thick = 0.012 + r * 0.012;
    parts.push(plate(discOutline(kind, r), thick, { bevel: 0.004, curve: 8, holes: [circle(r * 0.16)] }).clone().translate(0, 0, z));
    const face = z + thick / 2;
    if (corners) {
      // Ring pressed into the plate
      parts.push(...turned([[[0.67 * r, face - 0.001], [0.655 * r, face + 0.008], [0.62 * r, face + 0.013], [0.585 * r, face + 0.01], [0.565 * r, face - 0.001]]]));
      const size = 0.009 + r * 0.013;
      for (let i = 0; i < corners; i++) {
        const a = (i / corners) * TAU;
        // Bracket welded into the barrel, and the bolt that holds the plate to it
        parts.push(new BoxGeometry(r * 0.12, 0.05, 0.022).translate(r * 0.845, 0, z - thick * 0.5 - 0.009).rotateZ(a));
        parts.push(new BoxGeometry(0.012, 0.05, 0.05).translate(r * 0.886, 0, z - thick * 0.5 - 0.018).rotateZ(a));
        parts.push(new CylinderGeometry(size, size, size * 0.9, 6).rotateX(Math.PI / 2).translate(0.785 * r, 0, face + size * 0.4).rotateZ(a));
      }
    } else {
      // Dished middle of the welded disc.
      parts.push(...turned([[[0.74 * r, face - 0.001], [0.715 * r, face + 0.012], [0.67 * r, face + 0.02], [0.5 * r, face + 0.024], [0.16 * r, face + 0.024]]]));
    }
    return join(parts);
  });
}

/** Black cast parts: hub flange with its cap, or the planetary gear of a driven axle. */
export function agriHub(diameter: number, width: number, rimRatio: number, kind: AgriWheelKind, large: boolean): BufferGeometry {
  return cached(`agri-hub:${diameter}:${width}:${rimRatio}:${kind}:${large}`, () => {
    const r = (diameter / 2) * rimRatio;
    const hw = width / 2;
    const z = BUILD[kind].disc * hw;
    const parts: BufferGeometry[] = [];
    if (kind === 'driven' && large) {
      const end = Math.max(z + 0.07, hw * 0.74);
      parts.push(
        ...turned([
          [[0.36 * r, z], [0.36 * r, end - 0.03]],
          [[0.36 * r, end - 0.03], [0.345 * r, end - 0.024], [0.345 * r, end - 0.018], [0.36 * r, end - 0.012]],
          [[0.36 * r, end - 0.012], [0.345 * r, end - 0.001], [0.325 * r, end]],
          [[0.325 * r, end], [0.2 * r, end], [0.19 * r, end + 0.006], [0.0001, end + 0.006]],
        ]),
      );
      for (let i = 0; i < 6; i++) parts.push(new CylinderGeometry(0.008, 0.008, 0.01, 6).rotateX(Math.PI / 2).translate(0.265 * r, 0, end + 0.003).rotateZ((i / 6) * TAU + 0.3));
    } else if (kind === 'front') {
      const face = z + 0.03;
      const end = Math.max(face + 0.05, hw * 0.78);
      parts.push(
        ...turned([
          [[0.3 * r, face - 0.004], [0.3 * r, face + 0.006], [0.285 * r, face + 0.012]],
          [[0.285 * r, face + 0.012], [0.2 * r, face + 0.014]],
          [[0.2 * r, face + 0.014], [0.185 * r, end - 0.02]],
          [[0.185 * r, end - 0.02], [0.175 * r, end - 0.004], [0.15 * r, end], [0.0001, end]],
        ], 40),
      );
      parts.push(new CylinderGeometry(0.06 * r, 0.06 * r, 0.02, 6).rotateX(Math.PI / 2).translate(0, 0, end + 0.008));
    } else {
      const out = z + (kind === 'rear' ? 0.075 : 0.06);
      parts.push(
        ...turned([
          [[0.23 * r, z - 0.002], [0.23 * r, z + 0.018], [0.215 * r, z + 0.024]],
          [[0.215 * r, z + 0.024], [0.165 * r, z + 0.026]],
          [[0.165 * r, z + 0.026], [0.155 * r, out - 0.008], [0.14 * r, out]],
          [[0.14 * r, out], [0.0001, out]],
        ], 40),
      );
      parts.push(new CylinderGeometry(0.045 * r, 0.045 * r, 0.014, 24).rotateX(Math.PI / 2).translate(0, 0, out + 0.006));
    }
    return join(parts);
  });
}

/** Wheel nuts on their studs. */
export function agriNuts(diameter: number, width: number, rimRatio: number, kind: AgriWheelKind, large: boolean): BufferGeometry {
  return cached(`agri-nuts:${diameter}:${width}:${rimRatio}:${kind}:${large}`, () => {
    const r = (diameter / 2) * rimRatio;
    const { corners, nuts, disc } = BUILD[kind];
    const z = disc * (width / 2) + 0.006 + r * 0.006 + (corners ? 0 : 0.024);
    const size = 0.011 + r * 0.02;
    const ring = kind === 'driven' && large ? 0.465 : 0.36;
    const n = !large && kind !== 'front' ? 6 : nuts;
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.25) / n) * TAU;
      parts.push(new CylinderGeometry(size, size, size * 1.1, 6).rotateX(Math.PI / 2).translate(ring * r, 0, z + size * 0.5).rotateZ(a));
      parts.push(new CylinderGeometry(size * 0.5, size * 0.5, size * 1.2, 10).rotateX(Math.PI / 2).translate(ring * r, 0, z + size * 1.4).rotateZ(a));
    }
    return join(parts);
  });
}

/** Cast weight bolted to the disc of a rear wheel, with four slots and an open middle. */
export function wheelWeight(diameter: number, rimRatio: number): BufferGeometry {
  const r = (diameter / 2) * rimRatio;
  const slot = (i: number): Corner[] => {
    const a = i * 90 + 45;
    return [...arcPoints(0, 0, r * 0.635, a - 13, a + 13, 6), ...arcPoints(0, 0, r * 0.56, a + 13, a - 13, 6)];
  };
  return plate(circle(r * 0.7, 48), 0.07, { bevel: 0.016, holes: [circle(r * 0.43, 36), slot(0), slot(1), slot(2), slot(3)] });
}

/** Depth at which the disc of a wheel sits, from the middle of the tyre. */
export const discDepth = (width: number, kind: AgriWheelKind): number => (BUILD[kind].disc * width) / 2;
