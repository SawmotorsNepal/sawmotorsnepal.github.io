import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { drawingOf, type Assembly, type DrawingData } from '../../data/parts/catalogue';

/**
 * ACE's drawing of an assembly in the look of the site: light lines on the dark studio. When it
 * opens, its parts slide apart from the middle into their places and their numbers appear. A
 * tapped part, or one chosen in the list, lights up orange with its pointer and number.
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

/** `tag`: the chosen part's name and part number, laid over the top of the drawing. */
export function DrawingView({ assembly, part, onPick, tag }: { assembly: Assembly; part: string | null; onPick: (no: string) => void; tag?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const view = useRef({ zoom: 1, x: 0, y: 0, opened: 0, hover: -1, focused: '' });
  const draw = useRef<() => void>(() => undefined);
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
    view.current = { zoom: 1, x: 0, y: 0, opened: performance.now(), hover: -1, focused: '' };
    load(assembly.drawing).then(
      (p) => alive && (view.current.opened = performance.now(), setReady(p)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [assembly.drawing]);

  // Drawing
  useEffect(() => {
    const el = canvas.current;
    const frame = box.current;
    if (!ready || !el || !frame) return;
    const ctx = el.getContext('2d')!;
    const { data, rest, parts, chosen, paths, centres, numbers, printed, spacing, owner } = ready;
    const target = part ? shownAs(part, printed) : null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const middle = centres.reduce((m, c) => [m[0] + c[0] / centres.length, m[1] + c[1] / centres.length], [0, 0]);
    const reach = Math.max(1, ...centres.map((c) => Math.hypot(c[0] - middle[0], c[1] - middle[1])));
    let raf = 0;

    const paint = () => {
      raf = 0;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = frame.clientWidth;
      const H = frame.clientHeight;
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
        el.width = Math.round(W * dpr);
        el.height = Math.round(H * dpr);
      }
      const v = view.current;
      // A chosen part: zoomed in far enough to read the numbers, and moved into the room below
      // its tag, unless it can be seen and read where it is.
      const focus = target ? numbers.find((n) => n.texts.includes(target)) : undefined;
      if (focus && v.focused !== target) {
        v.focused = target!;
        const card = frame.querySelector<HTMLElement>('.parttag');
        const top = card ? card.offsetTop + card.offsetHeight + 8 : 8;
        const now = layout(ready, W, H, v);
        const sx = now.ox + focus.x * now.s;
        const sy = now.oy + focus.y * now.s;
        const seen = sx > 24 && sx < W - 24 && sy > top + 16 && sy < H - 64 && spacing * now.s >= LEGIBLE;
        if (!seen) {
          const base = layout(ready, W, H, { zoom: 1, x: 0, y: 0 });
          v.zoom = Math.min(6, Math.max(v.zoom, READABLE / Math.max(1, spacing * base.fit)));
          const at = layout(ready, W, H, { zoom: v.zoom, x: 0, y: 0 });
          v.x = W / 2 - (at.ox + focus.x * at.s);
          v.y = (top + H - 56) / 2 - (at.oy + focus.y * at.s);
        }
      }
      if (!target) v.focused = '';
      const { s, ox, oy } = layout(ready, W, H, v);
      const gap = spacing * s;
      const crowded = gap < LEGIBLE;
      const plain = !crowded && gap < READABLE;
      if ((frame.dataset.crowded === 'true') !== crowded) frame.dataset.crowded = String(crowded);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      ctx.imageSmoothingQuality = 'high';
      const t = reduced ? 1 : Math.min(1, (performance.now() - v.opened) / OPEN_MS);
      // The chosen part's outline lights up, unless it is another part's that the number only points at.
      const picked = new Set(numbers.filter((n) => target && n.texts.includes(target) && n.piece >= 0 && n.texts.includes(owner.get(n.piece) ?? '')).map((n) => n.piece));

      // Lines that belong to no part come last, with the numbers.
      ctx.globalAlpha = ease(Math.max(0, (t - 0.55) / 0.45));
      ctx.drawImage(rest, 0, 0);
      paths.forEach((path, i) => {
        const [cx, cy] = centres[i];
        // Parts nearer the middle arrive first; each slides out of the middle into its place.
        const order = Math.hypot(cx - middle[0], cy - middle[1]) / reach;
        const k = ease(Math.min(1, Math.max(0, (t - order * 0.35) / 0.65)));
        const dx = (middle[0] - cx) * 0.32 * (1 - k);
        const dy = (middle[1] - cy) * 0.32 * (1 - k);
        ctx.save();
        ctx.globalAlpha = 0.15 + 0.85 * k;
        ctx.translate(dx, dy);
        ctx.clip(path);
        const lit = picked.has(i);
        if (lit || i === v.hover) {
          ctx.globalAlpha = lit ? 0.18 : 0.08;
          ctx.fillStyle = lit ? CHOSEN : '#ffffff';
          ctx.fill(path);
          ctx.globalAlpha = 1;
        }
        const b = boundsOf(data.pieces[i], data.w, data.h);
        // Shown at a fraction of its size a line thins out of sight: twice over, it stays clear.
        for (let pass = s < 0.55 ? 2 : 1; pass > 0; pass--) ctx.drawImage(lit ? chosen : parts, b[0], b[1], b[2] - b[0], b[3] - b[1], b[0], b[1], b[2] - b[0], b[3] - b[1]);
        ctx.restore();
      });
      if (s < 0.55) {
        ctx.globalAlpha = ease(Math.max(0, (t - 0.55) / 0.45)) * 0.6;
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
        const lit = !!target && n.texts.includes(target);
        const used = n.texts.some((x) => rowOf(x) !== null);
        if (lit && n.line) {
          ctx.strokeStyle = CHOSEN;
          ctx.lineWidth = 2.6 / s;
          ctx.beginPath();
          ctx.moveTo(n.line[0], n.line[1]);
          ctx.lineTo(n.line[2], n.line[3]);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(n.line[2], n.line[3], 4 / s, 0, Math.PI * 2);
          ctx.fillStyle = CHOSEN;
          ctx.fill();
        }
        const label = n.texts.join(', ');
        // Close together: plain figures, edged in the ground colour so lines do not cut them.
        if (plain && !lit) {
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
        if (crowded && !lit) {
          ctx.globalAlpha = appear * (used ? 0.95 : 0.4);
          ctx.fillStyle = NUMBER;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 2.6 / s, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        const wide = Math.max(r * 2, ctx.measureText(label).width + r * 0.9);
        ctx.globalAlpha = appear * (used ? 1 : 0.45);
        ctx.fillStyle = lit ? CHOSEN : '#0d2533';
        ctx.strokeStyle = lit ? CHOSEN : NUMBER;
        ctx.lineWidth = 1.4 / s;
        pill(ctx, n.x - wide / 2, n.y - r, wide, r * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = lit ? '#14171a' : '#e8f6ff';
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
      if (t < 1) raf = requestAnimationFrame(paint);
    };
    draw.current = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    draw.current();
    const ro = new ResizeObserver(() => draw.current());
    ro.observe(frame);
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
        view.current.zoom = Math.min(6, Math.max(1, (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d));
        moved = 99;
        draw.current();
        return;
      }
      // Panning only when zoomed in: otherwise a finger scrolls the page.
      if (view.current.zoom > 1.01) {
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
      view.current.zoom = Math.min(6, Math.max(1, view.current.zoom * Math.exp(-e.deltaY * 0.002)));
      draw.current();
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

  const zoom = (f: number) => {
    const v = view.current;
    v.zoom = Math.min(6, Math.max(1, v.zoom * f));
    if (v.zoom === 1) v.x = v.y = 0;
    draw.current();
  };

  return (
    <div className={`drawing ${full ? 'drawing--full' : ''}`} ref={box}>
      <canvas ref={canvas} className="drawing__canvas" aria-hidden="true" />
      {tag}
      {!ready && !failed && <p className="drawing__wait">Opening the drawing</p>}
      {failed && <p className="drawing__wait">The drawing could not be loaded. The parts list below has every part.</p>}
      {ready && <p className="drawing__hint">Zoom in to read the numbers, or tap a part in the list</p>}
      <div className="drawing__zoom">
        <button type="button" onClick={() => setFull(!full)} aria-label={full ? 'Close full screen' : 'Full screen'} aria-pressed={full}>
          {full ? '✕' : '⛶'}
        </button>
        <button type="button" onClick={() => zoom(1.5)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={() => zoom(0)} aria-label="Whole drawing">
          ⤢
        </button>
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
