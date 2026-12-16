import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Geometry cache — every procedural primitive is created once per unique parameter
 * set and shared by every mesh that needs it (one GPU upload, many draws). Cached
 * geometries live for the app's lifetime; geometries that are unique to a mesh
 * (hoses, profiles) are created in components and disposed on unmount instead.
 */
const cache = new Map<string, BufferGeometry>();

export function cached<T extends BufferGeometry>(key: string, make: () => T): T {
  let g = cache.get(key) as T | undefined;
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

/** Corner signs, normals and triangles of a rounded box; only its size differs from box to box. */
const boxTemplates = new Map<number, { sign: Float32Array; normal: Float32Array; index: BufferAttribute }>();

function boxTemplate(segments: number) {
  let t = boxTemplates.get(segments);
  if (t) return t;
  const n = segments * 2 + 1;
  const grid = new BoxGeometry(1, 1, 1, n, n, n);
  const P = grid.attributes.position.array;
  const sign = new Float32Array(P.length);
  const normal = new Float32Array(P.length);
  // Points beside the (odd) middle row belong to a flat face, the others to an edge or corner.
  const half = 0.5 / n;
  for (let i = 0; i < P.length; i += 3) {
    let l = 0;
    for (let k = i; k < i + 3; k++) {
      sign[k] = Math.sign(P[k]);
      normal[k] = P[k] - sign[k] * half;
      l += normal[k] * normal[k];
    }
    l = Math.sqrt(l);
    for (let k = i; k < i + 3; k++) normal[k] /= l;
  }
  boxTemplates.set(segments, (t = { sign, normal, index: grid.index! }));
  return t;
}

/**
 * Box with rounded edges, smooth-shaded. Same surface as three's RoundedBoxGeometry with a
 * quarter of the vertices, and built in microseconds: a machine has hundreds of them.
 */
function roundedBox(w: number, h: number, d: number, segments: number, radius: number): BufferGeometry {
  const { sign, normal, index } = boxTemplate(segments);
  const n = normal.length;
  const size = [w, h, d];
  const inner = [w / 2 - radius, h / 2 - radius, d / 2 - radius];
  const position = new Float32Array(n);
  const uv = new Float32Array((n / 3) * 2);
  const face = n / 6;
  for (let i = 0, j = 0; i < n; i += 3, j += 2) {
    for (let k = 0; k < 3; k++) position[i + k] = sign[i + k] * inner[k] + normal[i + k] * radius;
    // One face after the other: ±x, ±y, ±z, mapped like three's BoxGeometry.
    const side = (i / face) | 0;
    const u = side < 2 ? 2 : 0;
    const v = side === 2 || side === 3 ? 2 : 1;
    uv[j] = 0.5 + (position[i + u] / size[u]) * (side === 0 || side === 5 ? -1 : 1);
    uv[j + 1] = 0.5 + (position[i + v] / size[v]) * (side === 2 ? -1 : 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3)); // shared between all boxes
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Smooth normals for extrusions. Faces that meet at less than `crease` degrees share a
 * normal, weighted by area: curves and bevels shade smoothly while the large flat faces
 * next to them stay flat. (ExtrudeGeometry itself shades every facet and shares no vertex.)
 * Corners that end up identical are joined, which leaves about a quarter of the vertices.
 */
function smoothNormals(source: BufferGeometry, crease = 48): BufferGeometry {
  const P = source.attributes.position.array as Float32Array;
  const T = source.attributes.uv.array as Float32Array;
  const n = P.length / 3;

  // Three entries per face: its normal scaled by area, and the same with unit length.
  const face = new Float32Array(n);
  const unit = new Float32Array(n);
  for (let i = 0; i < n; i += 3) {
    const o = i * 3;
    const ux = P[o + 3] - P[o];
    const uy = P[o + 4] - P[o + 1];
    const uz = P[o + 5] - P[o + 2];
    const vx = P[o + 6] - P[o];
    const vy = P[o + 7] - P[o + 1];
    const vz = P[o + 8] - P[o + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    face[i] = x;
    face[i + 1] = y;
    face[i + 2] = z;
    unit[i] = x / l;
    unit[i + 1] = y / l;
    unit[i + 2] = z / l;
  }

  // Hash table over the corners' positions; corners at one point form a chain.
  const mask = (1 << (33 - Math.clz32(n))) - 1;
  const first = new Int32Array(mask + 1).fill(-1);
  const next = new Int32Array(n);
  const key = new Int32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    const x = (key[o] = Math.round(P[o] * 2e4));
    const y = (key[o + 1] = Math.round(P[o + 1] * 2e4));
    const z = (key[o + 2] = Math.round(P[o + 2] * 2e4));
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
    for (let f = first[h]; f >= 0; f = first[h]) {
      if (key[f * 3] === x && key[f * 3 + 1] === y && key[f * 3 + 2] === z) break;
      h = (h + 1) & mask;
    }
    next[i] = first[h];
    first[h] = i;
  }

  const limit = Math.cos((crease * Math.PI) / 180);
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const index = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  let count = 0;
  for (let h = 0; h <= mask; h++) {
    const start = count;
    for (let v = first[h]; v >= 0; v = next[v]) {
      const f = v - (v % 3);
      let x = 0;
      let y = 0;
      let z = 0;
      for (let w = first[h]; w >= 0; w = next[w]) {
        const g = w - (w % 3);
        if (unit[f] * unit[g] + unit[f + 1] * unit[g + 1] + unit[f + 2] * unit[g + 2] < limit) continue;
        x += face[g];
        y += face[g + 1];
        z += face[g + 2];
      }
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      x /= l;
      y /= l;
      z /= l;
      const s = T[v * 2];
      const t = T[v * 2 + 1];
      let j = start;
      while (
        j < count &&
        (Math.abs(normal[j * 3] - x) + Math.abs(normal[j * 3 + 1] - y) + Math.abs(normal[j * 3 + 2] - z) > 2e-3 ||
          Math.abs(uv[j * 2] - s) + Math.abs(uv[j * 2 + 1] - t) > 1e-4)
      ) {
        j++;
      }
      if (j === count) {
        position[j * 3] = P[v * 3];
        position[j * 3 + 1] = P[v * 3 + 1];
        position[j * 3 + 2] = P[v * 3 + 2];
        normal[j * 3] = x;
        normal[j * 3 + 1] = y;
        normal[j * 3 + 2] = z;
        uv[j * 2] = s;
        uv[j * 2 + 1] = t;
        count++;
      }
      index[v] = j;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position.slice(0, count * 3), 3));
  g.setAttribute('normal', new BufferAttribute(normal.slice(0, count * 3), 3));
  g.setAttribute('uv', new BufferAttribute(uv.slice(0, count * 2), 2));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

export type V3 = readonly [number, number, number];

export const geo = {
  /** Flat plane facing +Z (decals, displays). */
  plane(w: number, h: number): BufferGeometry {
    return cached(`plane:${r3(w)}:${r3(h)}`, () => new PlaneGeometry(w, h));
  },
  /** Rounded box centred on the origin. Tiny bevels get one segment, visible ones two. */
  box(w: number, h: number, d: number, radius = 0.025): BufferGeometry {
    const k = `box:${r3(w)}:${r3(h)}:${r3(d)}:${r3(radius)}`;
    return cached(k, () =>
      radius > 0
        ? roundedBox(w, h, d, radius <= 0.012 ? 1 : 2, Math.min(radius, w / 2, h / 2, d / 2))
        : new BoxGeometry(w, h, d),
    );
  },
  /** Cylinder along +Y spanning y ∈ [0, h]. */
  cylY0(radius: number, h: number, seg = 28, open = false): BufferGeometry {
    const k = `cylY0:${r3(radius)}:${r3(h)}:${seg}:${open}`;
    return cached(k, () => new CylinderGeometry(radius, radius, h, seg, 1, open).translate(0, h / 2, 0));
  },
  /** Cylinder centred on the origin with its axis along Z (wheels, pins, drums). */
  cylZ(radius: number, len: number, seg = 36): BufferGeometry {
    const k = `cylZ:${r3(radius)}:${r3(len)}:${seg}`;
    return cached(k, () => new CylinderGeometry(radius, radius, len, seg).rotateX(Math.PI / 2));
  },
  /** Cylinder centred on the origin, axis along Y. */
  cyl(rt: number, rb: number, h: number, seg = 28): BufferGeometry {
    const k = `cyl:${r3(rt)}:${r3(rb)}:${r3(h)}:${seg}`;
    return cached(k, () => new CylinderGeometry(rt, rb, h, seg));
  },
  sphere(radius: number, seg = 16): BufferGeometry {
    return cached(`sph:${r3(radius)}:${seg}`, () => new SphereGeometry(radius, seg, Math.max(8, seg / 2)));
  },
  torus(radius: number, tube: number, arc = Math.PI * 2): BufferGeometry {
    return cached(`tor:${r3(radius)}:${r3(tube)}:${r3(arc)}`, () => new TorusGeometry(radius, tube, 12, 40, arc));
  },
  /**
   * Hydraulic sleeve: open cylinder spanning y ∈ [0, len] with an `aDist` attribute
   * (distance along the axis) consumed by the hydraulic-flow shader.
   */
  sleeve(radius: number, len: number): BufferGeometry {
    const k = `sleeve:${r3(radius)}:${r3(len)}`;
    return cached(k, () => {
      const g = new CylinderGeometry(radius, radius, len, 16, 12, true).translate(0, len / 2, 0);
      const pos = g.attributes.position;
      const dist = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) dist[i] = pos.getY(i);
      g.setAttribute('aDist', new BufferAttribute(dist, 1));
      return g;
    });
  },
};

/** Spur gear with trapezoid teeth. Axis along Z, centred. */
export function gearGeometry(radius: number, teeth: number, width: number): BufferGeometry {
  return cached(`gear:${r3(radius)}:${teeth}:${r3(width)}`, () => {
    const depth = (radius * 4.2) / teeth;
    const step = (Math.PI * 2) / teeth;
    const outline: Vector2[] = [];
    for (let i = 0; i < teeth; i++) {
      for (const [r, f] of [
        [radius - depth, 0],
        [radius - depth, 0.22],
        [radius, 0.36],
        [radius, 0.64],
        [radius - depth, 0.78],
      ] as const) {
        const a = (i + f) * step;
        outline.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r));
      }
    }
    const shape = new Shape(outline);
    const bore = new Path();
    bore.absarc(0, 0, radius * 0.24, 0, Math.PI * 2, true);
    shape.holes.push(bore);
    const geometry = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 16 });
    return geometry.translate(0, 0, -width / 2);
  });
}

export type TreadPattern = 'block' | 'traction' | 'diamond' | 'lug' | 'rib';

/**
 * One bar of an agricultural tyre: it starts just across the centre line, sweeps back towards
 * the shoulder, follows the crown and is wider at its foot than at its top.
 */
function lugBar(R: number, C: number, width: number, side: 1 | -1, start: number): BufferGeometry {
  const steps = 7;
  const half = width / 2;
  const sweep = (width * 0.5) / R;
  const foot = Math.min(0.037, R * 0.056);
  const top = foot * 0.7;
  const rows: number[][][] = [];
  for (let i = 0; i <= steps; i++) {
    const s = -0.06 + (1.05 * i) / steps;
    const angle = start - sweep * (1.15 * s - 0.32 * s * s);
    const y = side * s * half;
    // Crown of the carcass at this distance from the centre line, and the top of the bar.
    const drop = Math.max(0, s - 0.4);
    const low = C * (1 - 0.2 * drop * drop) - R * 0.014;
    const high = R * (1 - 0.075 * drop * drop) - (i === steps ? R * 0.016 : 0);
    const at = (r: number, off: number) => {
      const a = angle + off / R;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    };
    rows.push([at(low, -foot), at(high, -top), at(high, top), at(low, foot)]);
  }
  const points: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => points.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
  for (let i = 0; i < steps; i++) for (let k = 0; k < 3; k++) quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
  quad(rows[0][0], rows[0][1], rows[0][2], rows[0][3]);
  quad(rows[steps][3], rows[steps][2], rows[steps][1], rows[steps][0]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.computeVertexNormals();
  const count = points.length / 3;
  g.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
  g.setIndex(Array.from({ length: count }, (_, i) => i));
  return g;
}

/**
 * Tyre: rounded carcass (lathe) + merged tread lugs. Axle along Z.
 *  - 'block'    industrial / crane pattern: shoulder blocks + staggered centre blocks
 *  - 'traction' R-4 style angled bars (backhoe)
 *  - 'diamond'  R-3 style staggered diamonds (soil compactor)
 *  - 'lug'      R-1 style: tall, curved bars that meet in the middle (driven tractor wheels)
 *  - 'rib'      F-2 style: rings around the tyre (front wheels of 2WD tractors)
 * `rimRatio` is the bead radius as a share of the tyre radius.
 */
export function tyreGeometry(diameter: number, width: number, pattern: TreadPattern = 'block', rimRatio = 0.5): BufferGeometry {
  return cached(`tyre:${r3(diameter)}:${r3(width)}:${pattern}:${r3(rimRatio)}`, () => {
    const R = diameter / 2;
    const rim = R * rimRatio;
    const hw = width / 2;
    // Carcass crown radius; lugs stand proud of it. Diamond treads are shallow.
    const C = R * (pattern === 'diamond' ? 0.972 : pattern === 'lug' ? 0.922 : pattern === 'rib' ? 0.95 : 0.955);
    // Raised rings on the sidewall: rim protector and the two lettering bands.
    const sidewall = [
      [0.3, 0.965],
      [0.33, 1.0],
      [0.37, 1.0],
      [0.4, 0.975],
      [0.58, 0.985],
      [0.6, 1.015],
      [0.63, 1.015],
      [0.65, 0.985],
    ] as const;
    const profile = [
      new Vector2(rim, -hw * 0.8),
      new Vector2(rim + (C - rim) * 0.25, -hw * 0.97),
      ...sidewall.map(([t, w]) => new Vector2(rim + (C - rim) * t, -hw * w)),
      new Vector2(C * 0.95, -hw * 0.95),
      new Vector2(C * 0.99, -hw * 0.78),
      new Vector2(C, -hw * 0.4),
      new Vector2(C, 0),
      new Vector2(C, hw * 0.4),
      new Vector2(C * 0.99, hw * 0.78),
      new Vector2(C * 0.95, hw * 0.95),
      ...[...sidewall].reverse().map(([t, w]) => new Vector2(rim + (C - rim) * t, hw * w)),
      new Vector2(rim + (C - rim) * 0.25, hw * 0.97),
      new Vector2(rim, hw * 0.8),
    ];
    const parts: BufferGeometry[] = [new LatheGeometry(profile, 72)];
    const lugH = R - C + R * 0.012;
    const place = (lug: BufferGeometry, axial: number, a: number, twist: number) => {
      lug.rotateX(twist);
      lug.translate(C + lugH / 2 - R * 0.006, axial, 0);
      lug.rotateY(-a);
      parts.push(lug);
    };
    if (pattern === 'diamond') {
      const n = 30;
      const rows = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36];
      const side = width * 0.146;
      for (let i = 0; i < n; i++) {
        rows.forEach((row, j) => {
          const a = ((i + (j % 2) / 2) / n) * Math.PI * 2;
          const block = new BoxGeometry(lugH, side, side);
          // The outer rows follow the rounded shoulder.
          if (Math.abs(row) > 0.3) block.translate(-R * 0.012, 0, 0);
          place(block, row * width, a, Math.PI / 4);
        });
      }
    } else if (pattern === 'lug') {
      const n = Math.max(17, Math.round((Math.PI * diameter) / 0.192));
      for (let i = 0; i < n; i++) {
        for (const side of [-1, 1] as const) parts.push(lugBar(R, C, width, side, (i / n) * Math.PI * 2 + (side > 0 ? Math.PI / n : 0)));
      }
    } else if (pattern === 'rib') {
      const ring = (z: number, w: number, r: number) => {
        const h = w / 2;
        parts.push(
          new LatheGeometry([new Vector2(C * 0.985, z - h * 1.15), new Vector2(r, z - h * 0.8), new Vector2(r, z + h * 0.8), new Vector2(C * 0.985, z + h * 1.15)], 72),
        );
      };
      ring(0, width * 0.16, R);
      for (const side of [-1, 1]) {
        ring(side * width * 0.235, width * 0.13, R * 0.995);
        ring(side * width * 0.42, width * 0.11, R * 0.965);
      }
    } else if (pattern === 'traction') {
      const n = 22;
      for (let i = 0; i < n; i++) {
        for (const side of [-1, 1]) {
          const a = (i / n) * Math.PI * 2 + (side > 0 ? Math.PI / n : 0);
          place(new BoxGeometry(lugH * 1.1, width * 0.53, R * 0.095), side * width * 0.225, a, side * 0.58);
        }
      }
    } else {
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (const side of [-1, 1]) {
          place(new BoxGeometry(lugH, width * 0.3, R * 0.12), side * width * 0.34, a + (side > 0 ? Math.PI / n : 0), side * 0.18);
        }
        const stagger = i % 2 ? 1 : -1;
        place(new BoxGeometry(lugH * 0.9, width * 0.24, R * 0.1), stagger * width * 0.07, a + Math.PI / (2 * n), 0);
      }
    }
    const merged = mergeGeometries(parts, false)!;
    parts.forEach((p) => p.dispose());
    merged.rotateX(Math.PI / 2);
    return merged;
  });
}

/** Painted disc wheel: barrel, flanges and dished centre disc (dish faces +Z). Axle along Z. */
export function rimGeometry(diameter: number, width: number, rimRatio = 0.5): BufferGeometry {
  return cached(`rim:${r3(diameter)}:${r3(width)}:${r3(rimRatio)}`, () => {
    const R = diameter / 2;
    const rimR = R * rimRatio;
    const hw = width / 2;
    const parts: BufferGeometry[] = [];
    parts.push(new CylinderGeometry(rimR * 0.97, rimR * 0.97, width * 0.86, 40, 1, true));
    // Inside of the barrel, on both sides of the disc (faces the axle).
    parts.push(
      new LatheGeometry([new Vector2(rimR * 0.965, hw * 0.88), new Vector2(rimR * 0.955, hw * 0.5), new Vector2(rimR * 0.94, hw * 0.04)], 40),
      new LatheGeometry([new Vector2(rimR * 0.94, hw * 0.04), new Vector2(rimR * 0.965, -hw * 0.88)], 40),
    );
    for (const s of [-1, 1]) {
      parts.push(
        new LatheGeometry(
          [
            new Vector2(rimR * 0.97, s * hw * 0.84),
            new Vector2(rimR * 1.06, s * hw * 0.87),
            new Vector2(rimR * 1.07, s * hw * 0.92),
            new Vector2(rimR * 0.99, s * hw * 0.95),
          ].sort((p, q) => p.y - q.y),
          40,
        ),
      );
    }
    parts.push(
      new LatheGeometry(
        // outer → inner so the lathe normals face the viewer (+Y before rotation)
        [
          new Vector2(rimR * 0.97, hw * 0.04),
          new Vector2(rimR * 0.72, hw * 0.22),
          new Vector2(R * 0.28, hw * 0.38),
          new Vector2(R * 0.11, hw * 0.34),
        ],
        40,
      ),
    );
    const merged = mergeGeometries(parts, false)!;
    parts.forEach((p) => p.dispose());
    merged.rotateX(Math.PI / 2);
    return merged;
  });
}

/** Hub cap, stud nuts and disc hand-holes (dark), dish side +Z. Axle along Z. */
export function hubGeometry(diameter: number, width: number): BufferGeometry {
  return cached(`hub:${r3(diameter)}:${r3(width)}`, () => {
    const R = diameter / 2;
    const hw = width / 2;
    const parts: BufferGeometry[] = [];
    parts.push(new CylinderGeometry(R * 0.1, R * 0.13, hw * 0.5, 20).translate(0, hw * 0.55, 0));
    parts.push(new CylinderGeometry(R * 0.06, R * 0.1, hw * 0.12, 16).translate(0, hw * 0.86, 0));
    const studs = 10;
    for (let i = 0; i < studs; i++) {
      const a = (i / studs) * Math.PI * 2;
      parts.push(new CylinderGeometry(R * 0.022, R * 0.022, hw * 0.16, 6).translate(Math.cos(a) * R * 0.18, hw * 0.44, Math.sin(a) * R * 0.18));
    }
    const holes = 6;
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * Math.PI * 2 + 0.3;
      parts.push(new CylinderGeometry(R * 0.05, R * 0.05, 0.006, 14).translate(Math.cos(a) * R * 0.345, hw * 0.305, Math.sin(a) * R * 0.345));
    }
    const merged = mergeGeometries(parts, false)!;
    parts.forEach((p) => p.dispose());
    merged.rotateX(Math.PI / 2);
    return merged;
  });
}

/** Tube along a Catmull-Rom path with an arc-length `aDist` attribute (metres). */
export function hoseGeometry(points: readonly V3[], radius: number, tubular = Math.min(56, 10 + points.length * 9), radial = 10): BufferGeometry {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(p[0], p[1], p[2])),
    false,
    'catmullrom',
    0.25,
  );
  const g = new TubeGeometry(curve, tubular, radius, radial, false);
  const len = curve.getLength();
  const uv = g.attributes.uv;
  const dist = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) dist[i] = uv.getX(i) * len;
  g.setAttribute('aDist', new BufferAttribute(dist, 1));
  return g;
}

/** Outline point with an optional corner radius. */
export type Corner = readonly [x: number, y: number, radius?: number];

/** Points on an arc, to be used as outline corners. Angles in degrees, counter-clockwise. */
export function arcPoints(cx: number, cy: number, r: number, from: number, to: number, n = 18): Corner[] {
  return Array.from({ length: n + 1 }, (_, i): Corner => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

/** Mirror an outline about x = 0 (used when a part faces the other way). */
export const flipX = (points: readonly Corner[]): Corner[] => points.map(([x, y, r]): Corner => [-x, y, r]).reverse();

function trace<T extends Path>(path: T, points: readonly Corner[]): T {
  const n = points.length;
  points.forEach(([x, y, radius = 0], i) => {
    const [px, py] = points[(i - 1 + n) % n];
    const [qx, qy] = points[(i + 1) % n];
    const before = Math.hypot(px - x, py - y) || 1;
    const behind = Math.hypot(qx - x, qy - y) || 1;
    const r = Math.min(radius, before / 2, behind / 2);
    const ax = x + ((px - x) / before) * r;
    const ay = y + ((py - y) / before) * r;
    if (i === 0) path.moveTo(ax, ay);
    else path.lineTo(ax, ay);
    if (r > 0) path.quadraticCurveTo(x, y, x + ((qx - x) / behind) * r, y + ((qy - y) / behind) * r);
  });
  path.closePath();
  return path;
}

export interface PlateOptions {
  bevel?: number;
  holes?: readonly (readonly Corner[])[];
  /** Scale the depth linearly with height: [y0, scale at y0, y1, scale at y1]. */
  taper?: readonly [number, number, number, number];
  /** Lean the plate sideways: z shifts linearly with height, [y0, z0, y1, z1]. */
  lean?: readonly [number, number, number, number];
  /** Segments per rounded corner. */
  curve?: number;
}

/**
 * Panel cut from a side outline and extruded along Z, centred on z = 0. Corners can be
 * rounded, edges are bevelled and everything is smooth-shaded. Cached by content, so
 * rigs can declare outlines inline.
 */
export function plate(points: readonly Corner[], depth: number, options: PlateOptions = {}): BufferGeometry {
  return cached(`plate:${r3(depth)}:${JSON.stringify(points)}:${JSON.stringify(options)}`, () => {
    const { bevel = 0.012, holes = [], taper, lean, curve = 6 } = options;
    const b = Math.min(bevel, depth / 2 - 1e-4);
    const shape = trace(new Shape(), points);
    for (const hole of holes) shape.holes.push(trace(new Path(), hole));
    const g = new ExtrudeGeometry(shape, {
      depth: depth - 2 * Math.max(b, 0),
      bevelEnabled: b > 0,
      bevelSize: b,
      bevelOffset: -b, // the outline is the outer edge, not the edge before the bevel
      bevelThickness: b,
      bevelSegments: b > 0.02 ? 3 : 2,
      curveSegments: curve,
    });
    g.translate(0, 0, -(depth - 2 * Math.max(b, 0)) / 2);
    const p = g.attributes.position;
    if (taper || lean) {
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        let z = p.getZ(i);
        if (taper) z *= taper[1] + ((taper[3] - taper[1]) * (y - taper[0])) / (taper[2] - taper[0]);
        if (lean) z += lean[1] + ((lean[3] - lean[1]) * (y - lean[0])) / (lean[2] - lean[0]);
        p.setZ(i, z);
      }
    }
    return smoothNormals(g);
  });
}

/** Curved sheet (windscreen, fender skin, bucket back): a polyline given `thickness`, spanning `width`. */
export function sheet(points: readonly Corner[], thickness: number, width: number, options: Omit<PlateOptions, 'holes'> = {}): BufferGeometry {
  const n = points.length;
  const back: Corner[] = points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(n - 1, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [x - ((by - ay) / l) * thickness, y + ((bx - ax) / l) * thickness];
  });
  return plate([...points.map(([x, y]): Corner => [x, y]), ...back.reverse()], width, { bevel: 0, ...options });
}

/** Smooth line through points with rising x, without overshoot between them (monotone cubic). */
export function smoothLine(points: readonly (readonly [x: number, y: number])[]): (x: number) => number {
  const n = points.length;
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 1;
    while (points[i][0] < x) i++;
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const u = 1 - t;
    return y0 * (1 + 2 * t) * u * u + m[i - 1] * h * t * u * u + y1 * t * t * (3 - 2 * t) - m[i] * h * t * t * u;
  };
}

/**
 * Smooth-shaded surface over a grid of points: `at(i, j)` for 0 ≤ i ≤ nu and 0 ≤ j ≤ nv.
 * Its front looks along (direction of i) × (direction of j).
 */
export function surface(nu: number, nv: number, at: (i: number, j: number) => V3): BufferGeometry {
  const position = new Float32Array((nu + 1) * (nv + 1) * 3);
  const index: number[] = [];
  for (let i = 0, o = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++, o += 3) {
      position.set(at(i, j), o);
      if (i === nu || j === nv) continue;
      const a = i * (nv + 1) + j;
      index.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Solid of revolution about the Z axis from (radius, z) points, listed so the surface faces outward. */
export function lathe(points: readonly (readonly [radius: number, z: number])[], segments = 64): BufferGeometry {
  return cached(`lathe:${segments}:${JSON.stringify(points)}`, () =>
    new LatheGeometry(points.map(([r, z]) => new Vector2(r, z)), segments).rotateX(Math.PI / 2),
  );
}

/** Extrude a 2D side profile (x, y) along Z, centred on z = 0. */
export function profileGeometry(points: readonly (readonly [number, number])[], depth: number, bevel = 0.02): BufferGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const g = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.translate(0, 0, -depth / 2);
  return smoothNormals(g);
}
