import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { drawingOf, type Assembly, type DrawingData } from '../../data/parts/catalogue';

/**
 * ACE's drawing of an assembly in the look of the site: light lines on the dark studio. When it
 * opens, its parts slide apart from the middle into their places and their numbers appear. A
 * tapped part, or one chosen in the list, lights up orange with its pointer and number, and the
 * view moves to it and fits it in the window.
 *
 * Drawn on a canvas from the published picture (the lines) and the outlines of its parts (see
 * tools/parts/drawings.py). Zoom with the buttons, the wheel with Ctrl, or two fingers.
 */

const LINE = [196, 232, 255] as const;
const CHOSEN = '#ffa23d';
const NUMBER = '#36c6ff';
const OPEN_MS = 1100;

interface Prepared {
  data: DrawingData;
  /** Lines outside every part (pointers, centre lines), lines of the parts, and the parts in orange. */
  rest: HTMLCanvasElement;
  parts: HTMLCanvasElement;
  chosen: HTMLCanvasElement;
  paths: Path2D[];
  /** Middle of each part, and where it starts when the drawing opens. */
  centres: [number, number][];
  /** Numbers split where one label names several rows ("1,2A"). */
  numbers: { texts: string[]; x: number; y: number; piece: number; line: readonly number[] | null }[];
  /** Every number printed in the drawing. */
  printed: Set<string>;
  /** Usual distance from a number to the nearest other one. */
  spacing: number;
  /** What is drawn: the parts and their numbers, without the empty page around them. */
  crop: [number, number, number, number];
  /** For an outline that several numbers point at (bolts on a block), the one it belongs to. */
  owner: Map<number, string>;
}

/**
 * Pixels between two numbers on screen: from READABLE on each sits in its disc; from LEGIBLE on
 * they are plain figures with a dark edge, small but readable; closer still, dots, until zoomed in.
 */
const READABLE = 17;
const LEGIBLE = 10;

/** Scale and offset of the drawing in a window of W × H at the view's zoom and pan. */
function layout(p: Prepared, W: number, H: number, v: { zoom: number; x: number; y: number }) {
  const [x0, y0, x1, y1] = p.crop;
  const fit = Math.min(W / (x1 - x0), H / (y1 - y0)) * 0.96;
  const s = fit * v.zoom;
  return { fit, s, ox: (W - (x1 - x0) * s) / 2 - x0 * s + v.x, oy: (H - (y1 - y0) * s) / 2 - y0 * s + v.y };
}

/** "13A" → "13": one number in the drawing for the versions of a part. */
const base = (no: string) => no.replace(/[A-Z]+$/i, '');
/** "1.4" → "1": the parts of a kit that the drawing shows only as the kit. */
const kitOf = (no: string) => no.split('.')[0];
/** The printed number that shows a row of the table. */
const shownAs = (no: string, printed: Set<string>) => (printed.has(no) ? no : printed.has(base(no)) ? base(no) : printed.has(kitOf(no)) ? kitOf(no) : null);

/** The last drawings opened: each holds a few pictures of its full size, so only a couple stay. */
const cache = new Map<number, Promise<Prepared>>();
const KEEP = 3;

function layer(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

async function prepare(page: number): Promise<Prepared> {
  const { picture, data: url } = drawingOf({ drawing: page });
  const [data, image] = await Promise.all([
    fetch(url).then((r) => r.json() as Promise<DrawingData>),
    new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = picture;
    }),
  ]);
  const { w, h } = data;
  // Dark lines on white become light lines with the darkness as their opacity. Thin grey lines
  // count nearly as much as black ones, and every line gets a soft edge one pixel wide: shown
  // smaller than its picture, a drawing would otherwise fade into the dark ground.
  const ink = layer(w, h);
  const g = ink.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0, w, h);
  const pixels = g.getImageData(0, 0, w, h);
  const d = pixels.data;
  const strength = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const dark = 255 - (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
    strength[j] = dark < 16 ? 0 : Math.min(1, ((dark - 16) / 190) ** 0.65);
  }
  for (let y = 0, j = 0; y < h; y++) {
    for (let x = 0; x < w; x++, j++) {
      const near = Math.max(x > 0 ? strength[j - 1] : 0, x < w - 1 ? strength[j + 1] : 0, y > 0 ? strength[j - w] : 0, y < h - 1 ? strength[j + w] : 0);
      const i = j * 4;
      d[i] = LINE[0];
      d[i + 1] = LINE[1];
      d[i + 2] = LINE[2];
      d[i + 3] = 255 * Math.max(strength[j], near * 0.5);
    }
  }
  g.putImageData(pixels, 0, 0);
  const paths = data.pieces.map((polys) => {
    const p = new Path2D();
    for (const poly of polys) {
      p.moveTo(poly[0], poly[1]);
      for (let k = 2; k < poly.length; k += 2) p.lineTo(poly[k], poly[k + 1]);
      p.closePath();
    }
    return p;
  });
  const all = new Path2D();
  paths.forEach((p) => all.addPath(p));
  const parts = layer(w, h);
  const pg = parts.getContext('2d')!;
  pg.drawImage(ink, 0, 0);
  pg.globalCompositeOperation = 'destination-in';
  pg.fill(all);
  const rest = layer(w, h);
  const rg = rest.getContext('2d')!;
  rg.drawImage(ink, 0, 0);
  rg.globalCompositeOperation = 'destination-out';
  rg.fill(all);
  const chosen = layer(w, h);
  const cg = chosen.getContext('2d')!;
  cg.drawImage(parts, 0, 0);
  cg.globalCompositeOperation = 'source-in';
  cg.fillStyle = CHOSEN;
  cg.fillRect(0, 0, w, h);
  const centres = data.pieces.map((polys): [number, number] => {
    let x = 0;
    let y = 0;
    let n = 0;
    for (const poly of polys) for (let k = 0; k < poly.length; k += 2, n++) (x += poly[k]), (y += poly[k + 1]);
    return [x / Math.max(1, n), y / Math.max(1, n)];
  });
  const numbers = data.numbers.map(([text, x, y, piece, line]) => ({ texts: text.split(/[,;]/).map((t) => t.trim()).filter(Boolean), x, y, piece, line }));
  const nearest = numbers.map((n) => Math.min(...numbers.filter((m) => m !== n).map((m) => Math.hypot(m.x - n.x, m.y - n.y)), Infinity)).sort((a, b) => a - b);
  const spacing = nearest.length > 1 ? nearest[Math.floor(nearest.length / 2)] : Infinity;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (x: number, y: number) => ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
  for (const polys of data.pieces) for (const poly of polys) for (let k = 0; k < poly.length; k += 2) grow(poly[k], poly[k + 1]);
  for (const n of numbers) grow(n.x - 22, n.y - 14), grow(n.x + 22, n.y + 14);
  const crop: Prepared['crop'] = x1 > x0 ? [Math.max(0, x0 - 16), Math.max(0, y0 - 16), Math.min(w, x1 + 16), Math.min(h, y1 + 16)] : [0, 0, w, h];
  // Several numbers on one outline: it is the part with the lowest number (the crank case, 1A),
  // the others (a washer, a plug on it) only point at it.
  const owner = new Map<number, string>();
  const value = (t: string) => parseFloat(t) || Infinity;
  for (const n of numbers) {
    if (n.piece < 0) continue;
    const first = n.texts.reduce((a, b) => (value(b) < value(a) ? b : a));
    const was = owner.get(n.piece);
    if (was === undefined || value(first) < value(was)) owner.set(n.piece, first);
  }
  return { data, rest, parts, chosen, paths, centres, numbers, printed: new Set(numbers.flatMap((n) => n.texts)), spacing, crop, owner };
}

const load = (page: number) => {
  let p = cache.get(page);
  if (p) cache.delete(page);
  else {
    p = prepare(page);
    p.catch(() => cache.delete(page));
  }
  cache.set(page, p);
  while (cache.size > KEEP) cache.delete(cache.keys().next().value!);
  return p;
};

const ease = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** How far in the view goes: a few times the whole drawing, never so far that its lines blur. */
const MAX_ZOOM = 8;
/** Screen pixels for one pixel of the picture, at most: beyond it the scanned lines turn soft. */
const MAX_SCALE = 1.8;
/** The move to a chosen part; a longer way takes a little longer. */
const FLY_MS = 800;
/** At most this long a move waits for frames that came late. */
const HOLD_MS = 250;
/** The chosen part glows twice when the view arrives at it. */
const PULSE_MS = 1400;
/** Meanwhile the other parts step back. */
const DIM_MS = 350;
const DIMMED = 0.45;

const WHOLE = { zoom: 1, x: 0, y: 0 } as const;

/** The glow around the chosen part: strokes this many screen pixels wide, at this opacity. */
const GLOW: readonly (readonly [number, number])[] = [
  [11, 0.08],
  [6, 0.16],
  [2.2, 0.9],
];

/** Two pictures of the size of the drawing, used again for every drawing and every choice. */
const composed = { others: null as HTMLCanvasElement | null, mine: null as HTMLCanvasElement | null };

/** The drawing for a chosen part: every line but the part's, and the part's lines in orange. */
function compose(p: Prepared, own: Path2D) {
  const { w, h } = p.data;
  const fresh = (c: HTMLCanvasElement | null) => {
    const out = c ?? document.createElement('canvas');
    if (out.width !== w || out.height !== h) {
      out.width = w;
      out.height = h;
    }
    const g = out.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    return { out, g };
  };
  const a = fresh(composed.others);
  a.g.drawImage(p.rest, 0, 0);
  a.g.drawImage(p.parts, 0, 0);
  a.g.globalCompositeOperation = 'destination-out';
  a.g.fill(own);
  const b = fresh(composed.mine);
  b.g.drawImage(p.chosen, 0, 0);
  b.g.globalCompositeOperation = 'destination-in';
  b.g.fill(own);
  composed.others = a.out;
  composed.mine = b.out;
  return { others: a.out, mine: b.out };
}

/** A view as the drawing's scale and the point of the drawing in the middle of the room. */
interface Pose {
  s: number;
  cx: number;
  cy: number;
}

interface ViewState {
  zoom: number;
  x: number;
  y: number;
  opened: number;
  hover: number;
  /** The part the view was last brought to. */
  focused: string;
  /** A move of the view on its way; `seen` once a frame has shown it, `held` how long late frames held it back. */
  fly: { from: Pose; to: Pose; start: number; dur: number; dip: number; seen: boolean; held: number } | null;
  /** When the last frame was painted. */
  drawnAt: number;
  /** When the part was chosen, and when the view arrived at it. */
  chosenAt: number;
  landed: number;
  /** The last frame: the window's size and place, and where the drawing sat in it. */
  last: { W: number; H: number; top: number; s: number; ox: number; oy: number } | null;
}

const freshView = (): ViewState => ({ zoom: 1, x: 0, y: 0, opened: performance.now(), hover: -1, focused: '', fly: null, drawnAt: 0, chosenAt: 0, landed: 0, last: null });

/** Where a chosen part is framed: the window, clear of the owner's mark above and the buttons below. */
function room(W: number, H: number) {
  const t = Math.min(30, H * 0.08);
  const b = H - Math.min(62, H * 0.15);
  return { l: 16, t, r: W - 16, b, mx: W / 2, my: (t + b) / 2 };
}

/** The deepest zoom in a window of this size. */
const topZoom = (p: Prepared, W: number, H: number) => Math.max(1, Math.min(MAX_ZOOM, MAX_SCALE / layout(p, W, H, WHOLE).fit));

/** Zoom and pan that put the drawing at scale s with its corner at (ox, oy). */
function placed(p: Prepared, W: number, H: number, s: number, ox: number, oy: number) {
  const [x0, y0, x1, y1] = p.crop;
  return { zoom: s / layout(p, W, H, WHOLE).fit, x: ox - ((W - (x1 - x0) * s) / 2 - x0 * s), y: oy - ((H - (y1 - y0) * s) / 2 - y0 * s) };
}

function poseOf(p: Prepared, W: number, H: number, v: { zoom: number; x: number; y: number }): Pose {
  const { s, ox, oy } = layout(p, W, H, v);
  const f = room(W, H);
  return { s, cx: (f.mx - ox) / s, cy: (f.my - oy) / s };
}

function viewOf(p: Prepared, W: number, H: number, pose: Pose) {
  const f = room(W, H);
  return placed(p, W, H, pose.s, f.mx - pose.cx * pose.s, f.my - pose.cy * pose.s);
}

/**
 * The view of a chosen part: the part with its number and pointer filling most of the room, with
 * a little of the drawing around it. A part without an outline of its own (a washer, a plug on a
 * block) comes with what it sits on.
 */
function framing(p: Prepared, W: number, H: number, lit: Prepared['numbers'], own: Iterable<number>): Pose {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (x: number, y: number) => ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
  for (const n of lit) {
    grow(n.x - 22, n.y - 16);
    grow(n.x + 22, n.y + 16);
    if (n.line) {
      grow(n.line[0], n.line[1]);
      grow(n.line[2], n.line[3]);
    }
  }
  for (const i of own) {
    const b = boundsOf(p.data.pieces[i], p.data.w, p.data.h);
    grow(b[0], b[1]);
    grow(b[2], b[3]);
  }
  // Without an outline the part is only the end of its pointer: more of the drawing around it.
  const outlined = [...own].length > 0;
  const least = Math.max(outlined ? 140 : 220, (Number.isFinite(p.spacing) ? p.spacing : 50) * (outlined ? 3 : 5));
  const w = Math.max(x1 - x0, least) * 1.35;
  const h = Math.max(y1 - y0, least) * 1.35;
  const f = room(W, H);
  const { fit } = layout(p, W, H, WHOLE);
  const s = Math.min(fit * topZoom(p, W, H), Math.max(fit, Math.min((f.r - f.l) / w, (f.b - f.t) / h)));
  // The part in the middle of the room. Near an edge of the drawing it moves off the middle so
  // that no more than a third of the room stays empty; a drawing smaller than the room sits in
  // its middle. The part stays inside the room either way.
  const [c0, d0, c1, d1] = p.crop;
  const place = (c: number, a0: number, a1: number, half: number) => (a1 - a0 <= 2 * half ? (a0 + a1) / 2 : Math.min(a1 - half * 0.35, Math.max(a0 + half * 0.35, c)));
  return { s, cx: place((x0 + x1) / 2, c0, c1, (f.r - f.l) / 2 / s), cy: place((y0 + y1) / 2, d0, d1, (f.b - f.t) / 2 / s) };
}

/** `tag`: the chosen part's name and part number, in a bar above the drawing. */
export function DrawingView({ assembly, part, onPick, tag }: { assembly: Assembly; part: string | null; onPick: (no: string) => void; tag?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const view = useRef<ViewState>(freshView());
  const draw = useRef<() => void>(() => undefined);
  /** The zoom buttons: in or out by a factor, or 0 for the whole drawing. */
  const nudge = useRef<(f: number) => void>(() => undefined);
  /** Rows that this drawing shows, so numbers of rows the tractor does not use stay quiet. */
  const known = useMemo(() => new Set(assembly.rows.map((r) => r.no)), [assembly]);
  /** The row a printed number stands for: itself, the first version of it ("13" → 13A), or its kit. */
  const rowOf = useCallback(
    (text: string) => (known.has(text) ? text : (assembly.rows.find((r) => base(r.no) === text)?.no ?? assembly.rows.find((r) => kitOf(r.no) === text)?.no ?? null)),
    [known, assembly],
  );

  useEffect(() => {
    let alive = true;
    setReady(null);
    setFailed(false);
    view.current = freshView();
    load(assembly.drawing).then(
      (p) => alive && ((view.current.opened = performance.now()), setReady(p)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [assembly.drawing]);

  // Drawing. Before the browser shows the page: when the part's tag above the drawing comes or
  // goes, the window has its new size and the drawing is already painted for it.
  useLayoutEffect(() => {
    const el = canvas.current;
    const frame = box.current;
    const area = stage.current;
    if (!ready || !el || !frame || !area) return;
    const ctx = el.getContext('2d')!;
    const { data, rest, parts, chosen, paths, centres, numbers, printed, spacing, owner } = ready;
    const target = part ? shownAs(part, printed) : null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const middle = centres.reduce((m, c) => [m[0] + c[0] / centres.length, m[1] + c[1] / centres.length], [0, 0]);
    const reach = Math.max(1, ...centres.map((c) => Math.hypot(c[0] - middle[0], c[1] - middle[1])));
    // The numbers that show the chosen part, and the outlines that are its own: not another part's
    // that its number only points at.
    const lit = target ? numbers.filter((n) => n.texts.includes(target)) : [];
    const picked = new Set(lit.filter((n) => n.piece >= 0 && n.texts.includes(owner.get(n.piece) ?? '')).map((n) => n.piece));
    // The chosen part last, over its neighbours.
    const order = paths.map((_, i) => i).sort((a, b) => Number(picked.has(a)) - Number(picked.has(b)));
    const own = new Path2D();
    picked.forEach((i) => own.addPath(paths[i]));
    // Once the drawing has opened it stands still: composed once for this choice, every frame of a
    // move draws two pictures instead of cutting out each part anew.
    const still = picked.size ? compose(ready, own) : null;
    let raf = 0;
    /** The chosen part's outline, with a soft glow of a few wider strokes; k fades it with its part. */
    const glow = (path: Path2D, s: number, pulse: number, k: number) => {
      ctx.strokeStyle = CHOSEN;
      ctx.lineJoin = 'round';
      for (const [wide, alpha] of GLOW) {
        ctx.globalAlpha = k * alpha * (wide > 3 ? 0.7 + 0.9 * pulse : 1);
        ctx.lineWidth = wide / s;
        ctx.stroke(path);
      }
    };

    const flyTo = (to: Pose, W: number, H: number, start: number, ms: number) => {
      const v = view.current;
      if (reduced) {
        Object.assign(v, viewOf(ready, W, H, to));
        v.fly = null;
        return;
      }
      const from = poseOf(ready, W, H, v);
      // Far apart at this size: out a little on the way and back in, so the eye can follow.
      const far = (Math.hypot(to.cx - from.cx, to.cy - from.cy) * Math.min(from.s, to.s)) / Math.max(1, Math.min(W, H));
      v.fly = { from, to, start, dur: ms * (1 + Math.min(0.5, far * 0.2)), dip: Math.min(0.35, Math.max(0, (far - 0.6) * 0.25)), seen: false, held: 0 };
    };

    const paint = () => {
      raf = 0;
      const now = performance.now();
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = area.clientWidth;
      const H = area.clientHeight;
      if (!W || !H) return;
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
        el.width = Math.round(W * dpr);
        el.height = Math.round(H * dpr);
      }
      const v = view.current;
      // The window changed height, as the tag above it came or went: the drawing stays where it
      // was on the screen; showing it whole, it settles in the middle of its new window.
      const top = area.offsetTop;
      const last = v.last;
      if (last && last.W === W && (last.H !== H || last.top !== top)) {
        Object.assign(v, placed(ready, W, H, last.s, last.ox, last.oy - (top - last.top)));
        if (!v.fly && v.zoom < 1.001) flyTo(poseOf(ready, W, H, WHOLE), W, H, now, 350);
      }
      // A part newly chosen, in the drawing or in the list: the view moves to it and fits it in
      // the window. In a drawing that has just opened, it waits until the parts are in place.
      if ((target ?? '') !== v.focused) {
        v.focused = target ?? '';
        if (target && lit.length) {
          v.chosenAt = now;
          v.landed = 0;
          flyTo(framing(ready, W, H, lit, picked), W, H, Math.max(now, v.opened + OPEN_MS * 0.45), FLY_MS);
          if (!v.fly) v.landed = now;
        }
      }
      if (v.fly) {
        // A frame that came late (the page was busy with the list beside it) holds the move back
        // instead of letting it jump, a quarter of a second at most: a slow device still arrives.
        const hold = Math.min(now - v.drawnAt - 17, HOLD_MS - v.fly.held);
        if (v.fly.seen && now - v.drawnAt > 50 && hold > 0) {
          v.fly.start += hold;
          v.fly.held += hold;
        }
        v.fly.seen = true;
        const { from, to, start, dur, dip } = v.fly;
        const k = Math.min(1, Math.max(0, (now - start) / dur));
        const e = easeInOut(k);
        Object.assign(
          v,
          viewOf(ready, W, H, {
            s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e) * (1 - dip * Math.sin(Math.PI * e)),
            cx: from.cx + (to.cx - from.cx) * e,
            cy: from.cy + (to.cy - from.cy) * e,
          }),
        );
        if (k >= 1) {
          v.fly = null;
          if (target && !v.landed) v.landed = now;
        }
      }
      const { s, ox, oy } = layout(ready, W, H, v);
      const gap = spacing * s;
      const crowded = gap < LEGIBLE;
      const plain = !crowded && gap < READABLE;
      if ((frame.dataset.crowded === 'true') !== crowded) frame.dataset.crowded = String(crowded);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      ctx.imageSmoothingQuality = 'high';
      const t = reduced ? 1 : Math.min(1, (now - v.opened) / OPEN_MS);
      // While a part with an outline is chosen the others step back; it glows twice when the view
      // arrives. A part without one is shown by the end of its pointer, ringed.
      const dim = picked.size ? 1 - (1 - DIMMED) * (reduced ? 1 : ease(Math.min(1, (now - v.chosenAt) / DIM_MS))) : 1;
      const since = v.landed ? (now - v.landed) / PULSE_MS : 1;
      const pulse = !reduced && lit.length && since < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * 4 * since) : 0;

      // Shown at a fraction of its size a line thins out of sight: twice over, it stays clear.
      const thin = s < 0.55;
      if (t >= 1) {
        if (still) {
          ctx.globalAlpha = dim;
          ctx.drawImage(still.others, 0, 0);
          if (thin) ctx.drawImage(still.others, 0, 0);
          ctx.globalAlpha = 0.16 + 0.2 * pulse;
          ctx.fillStyle = CHOSEN;
          ctx.fill(own);
          glow(own, s, pulse, 1);
          ctx.globalAlpha = 1;
          ctx.drawImage(still.mine, 0, 0);
          if (thin) ctx.drawImage(still.mine, 0, 0);
        } else {
          ctx.globalAlpha = 1;
          ctx.drawImage(rest, 0, 0);
          ctx.drawImage(parts, 0, 0);
          if (thin) {
            ctx.drawImage(parts, 0, 0);
            ctx.globalAlpha = 0.6;
            ctx.drawImage(rest, 0, 0);
          }
        }
        if (v.hover >= 0 && !picked.has(v.hover)) {
          ctx.globalAlpha = 0.08;
          ctx.fillStyle = '#ffffff';
          ctx.fill(paths[v.hover]);
        }
      }
      // While it opens: lines that belong to no part come last, with the numbers.
      if (t < 1) ctx.globalAlpha = ease(Math.max(0, (t - 0.55) / 0.45)) * dim;
      if (t < 1) ctx.drawImage(rest, 0, 0);
      for (const i of t < 1 ? order : []) {
        const path = paths[i];
        const [cx, cy] = centres[i];
        // Parts nearer the middle arrive first; each slides out of the middle into its place.
        const k = ease(Math.min(1, Math.max(0, (t - (Math.hypot(cx - middle[0], cy - middle[1]) / reach) * 0.35) / 0.65)));
        const dx = (middle[0] - cx) * 0.32 * (1 - k);
        const dy = (middle[1] - cy) * 0.32 * (1 - k);
        const on = picked.has(i);
        const alpha = (0.15 + 0.85 * k) * (on ? 1 : dim);
        ctx.save();
        ctx.translate(dx, dy);
        if (on) glow(path, s, pulse, alpha);
        ctx.clip(path);
        if (on || i === v.hover) {
          ctx.globalAlpha = on ? 0.16 + 0.2 * pulse : 0.08;
          ctx.fillStyle = on ? CHOSEN : '#ffffff';
          ctx.fill(path);
        }
        ctx.globalAlpha = alpha;
        const b = boundsOf(data.pieces[i], data.w, data.h);
        for (let pass = thin ? 2 : 1; pass > 0; pass--) ctx.drawImage(on ? chosen : parts, b[0], b[1], b[2] - b[0], b[3] - b[1], b[0], b[1], b[2] - b[0], b[3] - b[1]);
        ctx.restore();
      }
      if (t < 1 && thin) {
        ctx.globalAlpha = ease(Math.max(0, (t - 0.55) / 0.45)) * 0.6 * dim;
        ctx.drawImage(rest, 0, 0);
      }

      // Numbers: a small disc each, the chosen one orange with its pointer. Where they stand close
      // together on a small screen, smaller discs, until the drawing is zoomed in.
      const r = Math.min(12, Math.max(8.5, spacing * s * 0.5)) / s;
      ctx.globalAlpha = 1;
      ctx.font = `700 ${r * 1.05}px Archivo, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      numbers.forEach((n, i) => {
        const appear = ease(Math.min(1, Math.max(0, (t - 0.6 - (i % 12) * 0.015) / 0.3)));
        if (appear <= 0) return;
        const on = !!target && n.texts.includes(target);
        const used = n.texts.some((x) => rowOf(x) !== null);
        if (on && n.line) {
          const pointer = new Path2D();
          pointer.moveTo(n.line[0], n.line[1]);
          pointer.lineTo(n.line[2], n.line[3]);
          glow(pointer, s, pulse, appear);
          ctx.globalAlpha = appear;
          ctx.beginPath();
          ctx.arc(n.line[2], n.line[3], 4 / s, 0, Math.PI * 2);
          ctx.fillStyle = CHOSEN;
          ctx.fill();
          if (!picked.has(n.piece)) {
            ctx.lineWidth = 2 / s;
            ctx.strokeStyle = CHOSEN;
            ctx.globalAlpha = appear * (0.55 + 0.45 * pulse);
            ctx.beginPath();
            ctx.arc(n.line[2], n.line[3], (11 + 7 * pulse) / s, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
        const label = n.texts.join(', ');
        // Close together: plain figures, edged in the ground colour so lines do not cut them.
        if (plain && !on) {
          ctx.globalAlpha = appear * (used ? 1 : 0.45);
          ctx.font = `700 ${11 / s}px Archivo, Arial, sans-serif`;
          ctx.lineJoin = 'round';
          ctx.lineWidth = 3.2 / s;
          ctx.strokeStyle = '#0a0c0f';
          ctx.strokeText(label, n.x, n.y);
          ctx.fillStyle = '#8fe0ff';
          ctx.fillText(label, n.x, n.y);
          ctx.font = `700 ${r * 1.05}px Archivo, Arial, sans-serif`;
          return;
        }
        // Too close together to read: a dot each, the chosen one still with its number.
        if (crowded && !on) {
          ctx.globalAlpha = appear * (used ? 0.95 : 0.4);
          ctx.fillStyle = NUMBER;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 2.6 / s, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        const wide = Math.max(r * 2, ctx.measureText(label).width + r * 0.9);
        ctx.globalAlpha = appear * (used ? 1 : 0.45);
        ctx.fillStyle = on ? CHOSEN : '#0d2533';
        ctx.strokeStyle = on ? CHOSEN : NUMBER;
        ctx.lineWidth = 1.4 / s;
        pill(ctx, n.x - wide / 2, n.y - r, wide, r * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = on ? '#14171a' : '#e8f6ff';
        ctx.fillText(label, n.x, n.y + r * 0.06);
      });
      // The owner's mark, in the corner of the window: the drawing is shown here to be looked at.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 0.5;
      ctx.font = '600 11px Archivo, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#bcc4cc';
      ctx.fillText('ACE catalogue · shown by SAW Motors · view only', W - 12, 12);
      ctx.globalAlpha = 1;
      v.last = { W, H, top, s, ox, oy };
      v.drawnAt = now;
      if (t < 1 || v.fly || (lit.length && (now - v.chosenAt < DIM_MS || since < 1))) raf = requestAnimationFrame(paint);
    };
    draw.current = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    nudge.current = (f: number) => {
      const W = area.clientWidth;
      const H = area.clientHeight;
      if (!W || !H) return;
      const at = poseOf(ready, W, H, view.current);
      const { fit } = layout(ready, W, H, WHOLE);
      const s = f ? Math.min(fit * topZoom(ready, W, H), Math.max(fit, at.s * f)) : fit;
      flyTo(s <= fit * 1.001 ? poseOf(ready, W, H, WHOLE) : { ...at, s }, W, H, performance.now(), 380);
      draw.current();
    };
    paint();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      paint();
    });
    ro.observe(area);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [ready, part, rowOf]);

  // Picking, zoom and pan
  useEffect(() => {
    const el = canvas.current;
    const frame = box.current;
    if (!ready || !el || !frame) return;
    const ctx = el.getContext('2d')!;
    const { paths, numbers } = ready;
    const toDrawing = (e: { clientX: number; clientY: number }) => {
      const rect = el.getBoundingClientRect();
      const { s, ox, oy } = layout(ready, rect.width, rect.height, view.current);
      return { x: (e.clientX - rect.left - ox) / s, y: (e.clientY - rect.top - oy) / s, s };
    };
    /** Zoom with the point under the pointer (or between two fingers) staying where it is. */
    const zoomAt = (clientX: number, clientY: number, zoom: number) => {
      const rect = el.getBoundingClientRect();
      const W = rect.width;
      const H = rect.height;
      const v = view.current;
      const was = layout(ready, W, H, v);
      const z = Math.min(topZoom(ready, W, H), Math.max(1, zoom));
      const s = was.fit * z;
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      v.fly = null;
      Object.assign(v, z <= 1.001 ? WHOLE : placed(ready, W, H, s, px - ((px - was.ox) / was.s) * s, py - ((py - was.oy) / was.s) * s));
      draw.current();
    };
    const hit = (x: number, y: number, s: number): { piece: number; no: string | null } => {
      const rowIn = (texts: string[]) => texts.map(rowOf).find((no) => no !== null) ?? null;
      const near = numbers.find((n) => Math.hypot(n.x - x, n.y - y) < Math.max(14, 16 / s));
      if (near) return { piece: near.piece, no: rowIn(near.texts) };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = paths.length - 1; i >= 0; i--) {
        if (ctx.isPointInPath(paths[i], x, y)) {
          const n = numbers.find((m) => m.piece === i && rowIn(m.texts) !== null);
          return { piece: i, no: n ? rowIn(n.texts) : null };
        }
      }
      return { piece: -1, no: null };
    };
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch: { d: number; zoom: number } | null = null;
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.current.zoom };
      }
    };
    const move = (e: PointerEvent) => {
      const before = pointers.get(e.pointerId);
      if (!before) {
        if (e.pointerType === 'mouse') {
          const p = toDrawing(e);
          const h = hit(p.x, p.y, p.s).piece;
          if (h !== view.current.hover) {
            view.current.hover = h;
            el.style.cursor = h >= 0 ? 'pointer' : '';
            draw.current();
          }
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d);
        moved = 99;
        return;
      }
      // Panning only when zoomed in: otherwise a finger scrolls the page.
      if (view.current.zoom > 1.01) {
        view.current.fly = null;
        view.current.x += e.clientX - before.x;
        view.current.y += e.clientY - before.y;
        moved += Math.abs(e.clientX - before.x) + Math.abs(e.clientY - before.y);
        draw.current();
      } else moved += Math.abs(e.clientX - before.x) + Math.abs(e.clientY - before.y);
    };
    const up = (e: PointerEvent) => {
      const was = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!was || moved > 8) return;
      const p = toDrawing(e);
      const h = hit(p.x, p.y, p.s);
      if (h.no) onPick(h.no);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, view.current.zoom * Math.exp(-e.deltaY * 0.002));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [ready, rowOf, onPick]);

  // Full screen: Escape or the button leaves it; the page under it does not scroll.
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    addEventListener('keydown', key);
    document.documentElement.dataset.drawingFull = '';
    draw.current();
    return () => {
      removeEventListener('keydown', key);
      delete document.documentElement.dataset.drawingFull;
      draw.current();
    };
  }, [full]);

  return (
    <div className={`drawing ${full ? 'drawing--full' : ''}`} ref={box}>
      {tag}
      <div className="drawing__stage" ref={stage}>
        <canvas ref={canvas} className="drawing__canvas" aria-hidden="true" />
        {!ready && !failed && <p className="drawing__wait">Opening the drawing</p>}
        {failed && <p className="drawing__wait">The drawing could not be loaded. The parts list below has every part.</p>}
        {/* Not while a part is chosen: the view is on it, and the hint would cover the drawing. */}
        {ready && !part && <p className="drawing__hint">Zoom in to read the numbers, or tap a part in the list</p>}
        <div className="drawing__zoom">
          <button type="button" onClick={() => setFull(!full)} aria-label={full ? 'Close full screen' : 'Full screen'} aria-pressed={full}>
            {full ? '✕' : '⛶'}
          </button>
          <button type="button" onClick={() => nudge.current(1.5)} aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => nudge.current(1 / 1.5)} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={() => nudge.current(0)} aria-label="Whole drawing">
            ⤢
          </button>
        </div>
      </div>
    </div>
  );
}

/** Rounded ends, drawn by hand: Safari 15 has no roundRect. */
function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
}

const bounds = new WeakMap<object, [number, number, number, number]>();
/** Rectangle of a part inside the picture (older browsers refuse to copy from outside it). */
function boundsOf(polys: readonly (readonly number[])[], w: number, h: number): [number, number, number, number] {
  let b = bounds.get(polys);
  if (b) return b;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of polys)
    for (let k = 0; k < poly.length; k += 2) {
      x0 = Math.min(x0, poly[k]);
      x1 = Math.max(x1, poly[k]);
      y0 = Math.min(y0, poly[k + 1]);
      y1 = Math.max(y1, poly[k + 1]);
    }
  b = [Math.max(0, Math.floor(x0) - 2), Math.max(0, Math.floor(y0) - 2), Math.min(w, Math.ceil(x1) + 2), Math.min(h, Math.ceil(y1) + 2)];
  bounds.set(polys, b);
  return b;
}
