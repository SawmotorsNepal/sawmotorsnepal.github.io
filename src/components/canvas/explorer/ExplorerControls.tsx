import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Raycaster, Vector2, Vector3, type Camera, type Mesh } from 'three';
import { stage, wake } from '../../../lib/stage';
import { explorer, setGlass, type Piece } from './explorer';

/**
 * Spare parts pages: the camera, the pieces and the labels of the areas. The machine comes
 * together when it appears; a slider takes it apart like an exploded drawing, each assembly in
 * one piece along one axis (see `explode`); an open area moves out of the machine whole, and
 * comes apart only with the slider, while the rest turns to faint blue glass. Dragging turns the machine; on a phone only
 * sideways, so that the page still scrolls.
 *
 * The labels never cover the machine: they stand in a column on each side of it, or on narrow
 * windows in rows above and below it, each with a line to its area. The camera frames the
 * machine in the room the labels leave.
 */
const v = new Vector3();
const goal = new Vector3();
const ray = new Raycaster();
const pointer = new Vector2();
const corner = new Vector3();
const INTRO_S = 2.6;
const ease = (t: number) => 1 - (1 - t) ** 3;
/** Pixels: from the window's edges, between the machine and its labels, between two labels. */
const EDGE = 10;
const GAP = 18;
const ROW = 6;
/** Narrower windows put the labels in rows above and below the machine, with short names. */
const ROWS_BELOW = 600;

export function ExplorerControls() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const st = useRef({ turn: 36, rise: 15, metre: 0.2, at: new Vector3(), centre: new Vector3(), radius: 3, intro: -1, ready: false, last: '', fit: 1, ox: 0.06, oy: 0.07, dragging: false, still: 0, top: 0 });

  // The machine is merged: its size and middle, and the start of its arrival.
  useEffect(() => {
    explorer.onReady = (first) => {
      const box = new Box3();
      for (const p of explorer.pieces) box.expandByObject(p.group);
      const s = st.current;
      box.getCenter(s.centre);
      s.radius = Math.max(1, box.getSize(v).length() / 2);
      s.top = box.max.y;
      explode(box, s.radius);
      // The first time the machine flies together; after a change it stays where it stands.
      if (first) {
        s.at.copy(s.centre);
        s.metre = 1 / (s.radius * 2.1);
        s.intro = matchMedia('(prefers-reduced-motion: reduce)').matches ? -1 : performance.now();
      }
      s.ready = true;
      wake();
    };
    return () => {
      explorer.onReady = null;
      stage.view = null;
      spots.clear();
    };
  }, []);

  // Turning and picking
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'pan-y';
    let start: { x: number; y: number; turn: number; rise: number; id: number; moved: boolean; touch: boolean } | null = null;
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY, turn: st.current.turn, rise: st.current.rise, id: e.pointerId, moved: false, touch: e.pointerType === 'touch' };
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) {
        if (e.pointerType === 'mouse') el.style.cursor = pick(e) ? 'pointer' : 'grab';
        return;
      }
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) start.moved = true;
      // A finger that moves up or down scrolls the page instead.
      if (start.touch && Math.abs(dy) > Math.abs(dx)) return;
      st.current.turn = start.turn - dx * 0.35;
      if (!start.touch) st.current.rise = Math.max(2, Math.min(70, start.rise + dy * 0.25));
      st.current.dragging = start.moved;
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const tapped = !start.moved;
      start = null;
      st.current.dragging = false;
      wake();
      if (!tapped) return;
      const area = pick(e);
      if (area) explorer.pick?.(area);
    };
    const pick = (e: PointerEvent): string | null => {
      const r = el.getBoundingClientRect();
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      const meshes = explorer.pieces.flatMap((p) => (p.glass > 0.5 ? [] : (p.group.children as Mesh[])));
      const hit = ray.intersectObjects(meshes, false)[0];
      const area = hit ? String(hit.object.userData.area ?? '') : '';
      return explorer.areas.includes(area) ? area : null;
    };
    const leave = () => (el.style.cursor = '');
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl, camera]);

  useFrame((_, dt) => {
    const s = st.current;
    if (!s.ready || !explorer.pieces.length) return;
    const now = performance.now();
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.5);
    const intro = s.intro < 0 ? 1 : Math.min(1, (now - s.intro) / 1000 / INTRO_S);
    // Arriving: from far apart into one machine.
    const arriving = 1.5 * (1 - ease(intro));
    const apart = Math.max(explorer.apart, arriving);
    // An area without pieces of its own in 3D (wiring, say) leaves the machine as it is.
    const areaPieces = explorer.open ? explorer.pieces.filter((p) => p.area === explorer.open) : [];
    const open = areaPieces.length ? explorer.open : null;
    const areaCentre = new Vector3();
    // An open area rises straight up until it hovers clear of the machine, above its own place.
    let lift = 0;
    if (areaPieces.length) {
      lift = Math.max(0, s.top - Math.min(...areaPieces.map((p) => p.box.min.y))) + 0.12 * s.radius;
      let total = 0;
      for (const p of areaPieces) {
        const w = Math.max(0.05, p.size);
        areaCentre.addScaledVector(p.centre, w);
        total += w;
      }
      areaCentre.divideScalar(total);
    }
    let moving = intro < 1;
    for (const p of explorer.pieces) {
      const mine = open !== null && p.area === open;
      // With an area open the slider spreads that area alone; the glass machine stays in one piece.
      goalOf(p, mine, lift, areaCentre, open !== null && !mine ? arriving : apart, goal);
      const glassGoal = open !== null && !mine ? 1 : 0;
      p.offset.lerp(goal, intro < 1 ? 1 : k);
      p.glass += (glassGoal - p.glass) * k;
      if (Math.abs(p.glass - glassGoal) < 0.01) p.glass = glassGoal;
      const glassy = p.glass > 0.5;
      if (glassy !== p.group.userData.glassy) {
        p.group.userData.glassy = glassy;
        setGlass(p, glassy);
      }
      if (!p.group.position.equals(p.offset)) {
        if (p.group.position.distanceToSquared(p.offset) > 1e-8) moving = true;
        p.group.position.copy(p.offset);
        p.group.userData.moved = true;
      }
    }

    // Camera: the whole machine, or the open area pulled out of it.
    if (areaPieces.length) {
      const box = new Box3();
      for (const p of areaPieces) box.expandByObject(p.group);
      box.getCenter(goal);
      // A small area is not flown into: the camera keeps a distance that shows the glass below it.
      const r = Math.max(0.35, 0.22 * s.radius, box.getSize(v).length() / 2);
      s.at.lerp(goal, k);
      s.metre += (Math.min(1 / (r * 3), 1.2) - s.metre) * k;
    } else {
      goal.copy(s.centre);
      s.at.lerp(goal, k);
      s.metre += (1 / (s.radius * (2.1 + apart * 0.9)) - s.metre) * k;
    }

    // Where the machine stands once it has arrived, on screen; the labels beside it, and the
    // room they leave, which the camera fills.
    const W = gl.domElement.clientWidth;
    const H = gl.domElement.clientHeight;
    const arrived = (p: Piece) => goalOf(p, open !== null && p.area === open, lift, areaCentre, open !== null && p.area !== open ? 0 : explorer.apart, goal);
    const framed = screenBox(camera, W, H, areaPieces.length ? areaPieces : explorer.pieces, arrived);
    // While the machine flies together the labels are laid out where it will stand, unseen.
    const room = placeLabels(camera, gl.domElement, open, framed, intro >= 0.92 ? null : arrived, dt);
    if (room.moving) moving = true;
    if (framed && room.free && !s.dragging) {
      const kf = 1 - Math.exp(-Math.min(dt, 0.1) * 6);
      // A margin around it: an open area a wide one, so that it stands clear of the glass.
      const margin = open ? 0.8 : 0.94;
      const f = margin * Math.min((room.free.x1 - room.free.x0) / Math.max(1, framed.x1 - framed.x0), (room.free.y1 - room.free.y0) / Math.max(1, framed.y1 - framed.y0));
      const dx = (room.free.x0 + room.free.x1 - framed.x0 - framed.x1) / 2;
      const dy = (room.free.y0 + room.free.y1 - framed.y0 - framed.y1) / 2;
      // Within limits: a small part is not blown up, a machine taken apart not shrunk to a dot.
      const fit = Math.min(open ? 1.25 : 1.6, Math.max(0.3, s.fit * f ** (intro < 1 ? 1 : kf)));
      const snap = intro < 1 ? 1 : kf;
      // At its limit the fit stays where it is: only a change that can still be seen keeps drawing.
      if (Math.abs(fit / s.fit - 1) > 0.001 || Math.abs(dx * snap) > 0.2 || Math.abs(dy * snap) > 0.2) moving = true;
      s.fit = fit;
      s.ox += (dx / W) * snap;
      s.oy += (dy / H) * snap;
    }
    stage.view = { turn: s.turn, rise: s.rise, fov: 30, at: [s.at.x, s.at.y, s.at.z], x: 0.5 + s.ox, y: 0.5 + s.oy, metre: s.metre * s.fit };

    const key = `${s.turn}:${s.rise}:${s.metre.toFixed(4)}:${s.at.x.toFixed(4)}`;
    if (moving || key !== s.last) wake();
    // The lines to the labels wait until the machine has come to rest: lines that sweep across
    // moving pieces are what made it hard to follow.
    if (moving || key !== s.last || s.dragging) s.still = now;
    const root = explorer.labels.values().next().value?.parentElement;
    const calm = now - s.still > 220 ? 'true' : 'false';
    if (root && root.dataset.calm !== calm) root.dataset.calm = calm;
    if (calm === 'false') wake();
    s.last = key;
  }, -1);

  return null;
}

/** Each piece's way out of the machine when it is fully taken apart (`explode`). */
const exploded = new WeakMap<Piece, Vector3>();

/**
 * Plans the exploded view, as in a parts drawing: every assembly moves along one axis of the
 * machine, the one in whose direction it lies furthest out (up, forward, back or to its side,
 * never into the ground), and the further out it lies, the further it goes, so that neighbours
 * on the same side do not end up on top of each other. The middle of the machine stays as the
 * reference. An assembly keeps its pieces together; only one spread over the whole machine
 * (the four wheels, the lamps at both ends) moves piece by piece.
 */
function explode(machine: Box3, radius: number) {
  // The middle of the machine by its mass, not its box: a backhoe's arms, raised for travel,
  // would put the box's middle at the height of the cab.
  const centre = new Vector3();
  let weight = 0;
  for (const p of explorer.pieces) {
    centre.addScaledVector(p.centre, p.size);
    weight += p.size;
  }
  if (weight > 0) centre.divideScalar(weight);
  else machine.getCenter(centre);
  const half = machine.getSize(new Vector3()).multiplyScalar(0.5).max(new Vector3(0.05, 0.05, 0.05));
  const whole = half.length() * 2;
  const byArea = new Map<string, Piece[]>();
  for (const p of explorer.pieces) byArea.set(p.area, [...(byArea.get(p.area) ?? []), p]);
  const way = (at: Vector3) => {
    const rel = new Vector3().subVectors(at, centre);
    const e = rel.clone().divide(half);
    const x = Math.abs(e.x);
    // Up wins over a near tie, as in a drawing: a cab or a canopy lifts off rather than sliding back.
    const y = Math.max(0, e.y) * 1.6;
    const z = Math.abs(e.z);
    const most = Math.max(x, y, z);
    if (most < 0.08) return new Vector3(0, 0.1 * radius, 0); // the core lifts a little, no more
    // A clear step for every assembly, and its own distance out on top of it, so that the outer
    // of two neighbours goes further. Long arms (a backhoe's) make the machine wide, so the step
    // is in metres, not in parts of its size.
    const step = (d: number) => 0.34 * radius + 0.8 * Math.abs(d);
    if (most === y) return new Vector3(0, step(rel.y), 0);
    if (most === x) return new Vector3(Math.sign(rel.x) * step(rel.x), 0.06 * radius, 0);
    return new Vector3(0, 0.06 * radius, Math.sign(rel.z) * step(rel.z));
  };
  for (const pieces of byArea.values()) {
    const box = new Box3();
    for (const p of pieces) box.union(p.box);
    if (box.getSize(v).length() < 0.6 * whole) {
      const together = way(box.getCenter(new Vector3()));
      for (const p of pieces) exploded.set(p, together);
    } else for (const p of pieces) exploded.set(p, way(p.centre));
  }
}

/** Where a piece goes: apart with its assembly, or up out of the machine with its open area. */
function goalOf(p: Piece, mine: boolean, lift: number, areaCentre: Vector3, apart: number, out: Vector3) {
  if (!mine) return out.copy(exploded.get(p) ?? v.set(0, 0, 0)).multiplyScalar(apart);
  // In one piece; the slider spreads it, its pieces away from its middle.
  out.subVectors(p.centre, areaCentre).multiplyScalar(0.9 * Math.min(1, apart));
  out.y += lift;
  return out;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The pieces on screen, each moved by `offset`, as a rectangle in pixels of the canvas. */
function screenBox(camera: Camera, W: number, H: number, pieces: readonly Piece[], offset: (p: Piece) => Vector3): Rect | null {
  const r: Rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of pieces) {
    const o = offset(p);
    const { min, max } = p.box;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).add(o).project(camera);
      if (corner.z > 1) continue;
      const x = (corner.x * 0.5 + 0.5) * W;
      const y = (-corner.y * 0.5 + 0.5) * H;
      if (x < r.x0) r.x0 = x;
      if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y;
      if (y > r.y1) r.y1 = y;
    }
  }
  return r.x1 > r.x0 && r.y1 > r.y0 ? r : null;
}

/** Each label's place as it glides to its goal, and the point on the machine its line goes to. */
interface Spot {
  x: number;
  y: number;
  ax: number;
  ay: number;
  /** Column (−1 left, 1 right) or row band (−1 above, 1 below) it stood in. */
  side: number;
  shown: boolean;
}
const spots = new Map<string, Spot>();

interface Item {
  area: string;
  el: HTMLElement;
  w: number;
  h: number;
  ax: number;
  ay: number;
  size: number;
  side: number;
  x: number;
  y: number;
  placed: boolean;
}

/**
 * Labels of the areas beside the machine (`framed`), the open area's alone. Returns the room
 * they leave for the machine, and whether a label is still gliding.
 */
function placeLabels(camera: Camera, canvas: HTMLCanvasElement, open: string | null, framed: Rect | null, arriving: ((p: Piece) => Vector3) | null, dt: number): { free: Rect | null; moving: boolean } {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const frame = canvas.getBoundingClientRect();
  const root = explorer.labels.values().next().value?.parentElement;
  const bands = W < ROWS_BELOW;
  if (root && root.dataset.mode !== (bands ? 'rows' : 'columns')) root.dataset.mode = bands ? 'rows' : 'columns';
  // Text over the canvas stays uncovered.
  const keep: Rect[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-keep-clear]')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) keep.push({ x0: r.left - frame.left, y0: r.top - frame.top, x1: r.right - frame.left, y1: r.bottom - frame.top });
  }

  // The point of each area its line goes to: the middle of its biggest piece, of the big ones
  // the one nearest the eye (the near wheel, not the far one).
  const items: Item[] = [];
  const byArea = new Map<string, Piece[]>();
  for (const p of explorer.pieces) {
    const list = byArea.get(p.area);
    if (list) list.push(p);
    else byArea.set(p.area, [p]);
  }
  for (const [area, el] of explorer.labels) {
    const own = byArea.get(area);
    if (!own || !framed || (open !== null && area !== open)) continue;
    const biggest = Math.max(...own.map((p) => p.size));
    let best: Piece | null = null;
    let near = Infinity;
    for (const p of own) {
      if (p.size < biggest * 0.6) continue;
      const d = v.copy(p.centre).add(arriving ? arriving(p) : p.offset).distanceToSquared(camera.position);
      if (d < near) {
        near = d;
        best = p;
      }
    }
    if (!best) continue;
    v.copy(best.centre).add(arriving ? arriving(best) : best.offset).project(camera);
    if (v.z > 1) continue;
    const ax = (v.x * 0.5 + 0.5) * W;
    const ay = (-v.y * 0.5 + 0.5) * H;
    if (ax < 0 || ax > W || ay < 0 || ay > H) continue;
    items.push({ area, el, w: el.offsetWidth || 80, h: el.offsetHeight || 26, ax, ay, size: biggest, side: 0, x: 0, y: 0, placed: false });
  }

  let free: Rect | null = null;
  if (framed && items.length) free = bands ? inRows(items, framed, keep, W, H) : inColumns(items, framed, keep, W, H);
  else if (framed) free = { x0: EDGE, y0: EDGE, x1: W - EDGE, y1: H - EDGE };
  if (free) free = clearOf(free, keep);

  // Glide to the places, and draw the lines.
  const kl = 1 - Math.exp(-Math.min(dt, 0.1) * 12);
  let moving = false;
  const placed = new Set<string>();
  for (const it of items) {
    if (!it.placed || arriving) continue;
    placed.add(it.area);
    let spot = spots.get(it.area);
    if (!spot || !spot.shown) {
      spot = { x: it.x, y: it.y, ax: it.ax, ay: it.ay, side: it.side, shown: true };
      spots.set(it.area, spot);
    } else {
      spot.x += (it.x - spot.x) * kl;
      spot.y += (it.y - spot.y) * kl;
      spot.ax += (it.ax - spot.ax) * kl;
      spot.ay += (it.ay - spot.ay) * kl;
      spot.side = it.side;
      if (Math.abs(it.x - spot.x) + Math.abs(it.y - spot.y) + Math.abs(it.ax - spot.ax) + Math.abs(it.ay - spot.ay) > 0.6) moving = true;
      else Object.assign(spot, { x: it.x, y: it.y, ax: it.ax, ay: it.ay });
    }
    it.el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    if (it.el.dataset.hidden !== '') it.el.dataset.hidden = '';
    const lead = explorer.leaders.get(it.area);
    if (lead) {
      // From the label's edge that faces the machine, a short straight piece, then to the point.
      const midY = spot.y + it.h / 2;
      let d: string;
      if (bands) {
        const [x, y] = leaderOf({ ...it, x: spot.x, y: spot.y, ax: spot.ax }, true);
        d = `M${x.toFixed(1)} ${y.toFixed(1)}L${spot.ax.toFixed(1)} ${spot.ay.toFixed(1)}`;
      } else {
        const x = it.side < 0 ? spot.x + it.w : spot.x;
        const elbow = x + it.side * -10;
        d = `M${x.toFixed(1)} ${midY.toFixed(1)}L${elbow.toFixed(1)} ${midY.toFixed(1)}L${spot.ax.toFixed(1)} ${spot.ay.toFixed(1)}`;
      }
      const path = lead.firstElementChild as SVGPathElement;
      const dot = lead.lastElementChild as SVGCircleElement;
      path.setAttribute('d', d);
      dot.setAttribute('cx', spot.ax.toFixed(1));
      dot.setAttribute('cy', spot.ay.toFixed(1));
      if (lead.dataset.hidden !== '') lead.dataset.hidden = '';
    }
  }
  for (const [area, el] of explorer.labels) {
    if (placed.has(area)) continue;
    el.dataset.hidden = 'true';
    const lead = explorer.leaders.get(area);
    if (lead) lead.dataset.hidden = 'true';
    const spot = spots.get(area);
    if (spot) spot.shown = false;
  }
  return { free, moving };
}

/** Vertical room for labels between `x0` and `x1`: below what stands at the top, above what stands at the bottom. */
function span(keep: readonly Rect[], x0: number, x1: number, H: number): [number, number] {
  let top = EDGE;
  let bottom = H - EDGE;
  for (const r of keep) {
    if (r.x1 <= x0 || r.x0 >= x1) continue;
    if (r.y0 + r.y1 < H) top = Math.max(top, r.y1 + ROW);
    else bottom = Math.min(bottom, r.y0 - ROW);
  }
  return [top, bottom];
}

/** A column on each side of the machine, each label at the height of its point as far as room allows. */
function inColumns(items: Item[], framed: Rect, keep: readonly Rect[], W: number, H: number): Rect {
  const mid = (framed.x0 + framed.x1) / 2;
  const hold = (framed.x1 - framed.x0) * 0.08;
  for (const it of items) {
    const before = spots.get(it.area);
    const was = before?.shown ? before.side : 0;
    it.side = it.ax < mid + (was > 0 ? -hold : was < 0 ? hold : 0) ? -1 : 1;
  }
  // Neither side much fuller than the other: the points nearest the middle change sides.
  const left = () => items.filter((i) => i.side < 0);
  const right = () => items.filter((i) => i.side > 0);
  while (left().length - right().length > 2) left().reduce((a, b) => (b.ax > a.ax ? b : a)).side = 1;
  while (right().length - left().length > 2) right().reduce((a, b) => (b.ax < a.ax ? b : a)).side = -1;

  const free: Rect = { x0: EDGE, y0: EDGE, x1: W - EDGE, y1: H - EDGE };
  for (const side of [-1, 1]) {
    const col = items.filter((i) => i.side === side).sort((a, b) => a.ay - b.ay);
    if (!col.length) continue;
    const wide = Math.max(...col.map((i) => i.w));
    const [top, bottom] = side < 0 ? span(keep, EDGE, EDGE + wide, H) : span(keep, W - EDGE - wide, W - EDGE, H);
    stack(col, top, bottom);
    for (const it of col) it.x = side < 0 ? Math.max(EDGE, framed.x0 - GAP - it.w) : Math.min(W - EDGE - it.w, framed.x1 + GAP);
    // Two neighbours whose lines cross change places.
    const shown = col.filter((i) => i.placed);
    for (let pass = 0; pass < 4; pass++) {
      let swapped = false;
      for (let i = 0; i + 1 < shown.length; i++) {
        const [a, b] = [shown[i], shown[i + 1]];
        if (!crosses(leaderOf(a, false), leaderOf(b, false))) continue;
        [a.y, b.y] = [b.y + b.h - a.h, a.y];
        [shown[i], shown[i + 1]] = [b, a];
        swapped = true;
      }
      if (!swapped) break;
    }
    if (side < 0) free.x0 = EDGE + wide + GAP;
    else free.x1 = W - EDGE - wide - GAP;
  }
  // Above and below the machine: what stands over the canvas there.
  const [top, bottom] = span(keep, free.x0, free.x1, H);
  free.y0 = top + ROW;
  free.y1 = bottom - ROW;
  return free;
}

/** Labels of one column in the order of their points, pushed apart; the smallest areas wait when room is short. */
function stack(col: Item[], top: number, bottom: number) {
  let list = col.slice();
  while (list.length && list.reduce((n, i) => n + i.h + ROW, -ROW) > bottom - top) {
    const smallest = list.reduce((a, b) => (b.size < a.size ? b : a));
    list = list.filter((i) => i !== smallest);
  }
  let y = top;
  for (const it of list) {
    it.y = Math.max(y, Math.min(it.ay - it.h / 2, bottom - it.h));
    y = it.y + it.h + ROW;
  }
  let limit = bottom;
  for (let i = list.length - 1; i >= 0; i--) {
    list[i].y = Math.min(list[i].y, limit - list[i].h);
    limit = list[i].y - ROW;
    list[i].placed = true;
  }
}

/**
 * Narrow windows: a row above and a row below the machine, each label as near its point as room
 * allows. A second row would hide the lines of the first behind its labels; the areas that find
 * no room are in the list below the window, and a tap on the machine opens them as well.
 */
function inRows(items: Item[], framed: Rect, keep: readonly Rect[], W: number, H: number): Rect {
  const h = Math.max(...items.map((i) => i.h));
  // Bars across the window close a band; a card in a corner only shortens the rows beside it.
  const [top, bottom] = span(keep.filter((r) => r.x1 - r.x0 >= W / 2), EDGE, W - EDGE, H);
  const width = W - 2 * EDGE;
  const needed = Math.ceil((items.reduce((n, i) => n + i.w + 8, 0) * 1.15) / width);
  const rows = Math.max(1, Math.min(2, needed, Math.floor((bottom - top) / (2.4 * (h + ROW)))));
  const above = Math.ceil(rows / 2);
  const below = rows - above;
  // Above or below by the height of the point; the fuller side gives the points nearest the middle away.
  const mid = (framed.y0 + framed.y1) / 2;
  const hold = (framed.y1 - framed.y0) * 0.08;
  for (const it of items) {
    const before = spots.get(it.area);
    const was = before?.shown ? before.side : 0;
    it.side = below === 0 || it.ay < mid + (was > 0 ? -hold : was < 0 ? hold : 0) ? -1 : 1;
  }
  const load = (side: number) => items.reduce((n, i) => n + (i.side === side ? i.w + 8 : 0), 0);
  const room = (side: number) => (side < 0 ? above : below) * width * 0.9;
  for (const side of [-1, 1]) {
    while (below > 0 && load(side) > room(side) && load(-side) < room(-side)) {
      const own = items.filter((i) => i.side === side);
      own.reduce((a, b) => (side < 0 ? (b.ay > a.ay ? b : a) : b.ay < a.ay ? b : a)).side = -side;
    }
  }
  for (const side of [-1, 1]) {
    const count = side < 0 ? above : below;
    if (!count) continue;
    const band = items.filter((i) => i.side === side).sort((a, b) => a.ax - b.ax);
    for (let r = 0; r < count; r++) {
      const y = side < 0 ? top + (count - 1 - r) * (h + ROW) : bottom - h - (count - 1 - r) * (h + ROW);
      let lo = EDGE;
      let hi = W - EDGE;
      for (const k of keep) {
        if (k.x1 - k.x0 >= W / 2 || k.y1 <= y || k.y0 >= y + h) continue;
        if (k.x0 + k.x1 > W) hi = Math.min(hi, k.x0 - 8);
        else lo = Math.max(lo, k.x1 + 8);
      }
      row(band.filter((_, i) => i % count === r), y, side, lo, hi);
    }
  }
  return { x0: EDGE, y0: above ? top + above * (h + ROW) - ROW + GAP : top + ROW, x1: W - EDGE, y1: below ? bottom - below * (h + ROW) + ROW - GAP : bottom - ROW };
}

/** One row of labels between `lo` and `hi`, in the order of their points, pushed apart; the smallest areas wait when room is short. */
function row(list: Item[], y: number, side: number, lo: number, hi: number): Item[] {
  while (list.length && list.reduce((n, i) => n + i.w + 8, -8) > hi - lo) {
    const smallest = list.reduce((a, b) => (b.size < a.size ? b : a));
    list = list.filter((i) => i !== smallest);
  }
  const lay = () => {
    let x = lo;
    for (const it of list) {
      it.x = Math.max(x, Math.min(it.ax - it.w / 2, hi - it.w));
      x = it.x + it.w + 8;
    }
    let limit = hi;
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].x = Math.min(list[i].x, limit - list[i].w);
      limit = list[i].x - 8;
    }
  };
  for (const it of list) Object.assign(it, { y, side, placed: true });
  lay();
  // Two neighbours whose lines cross change places.
  for (let pass = 0; pass < 4; pass++) {
    let swapped = false;
    for (let i = 0; i + 1 < list.length; i++) {
      if (!crosses(leaderOf(list[i], true), leaderOf(list[i + 1], true))) continue;
      [list[i], list[i + 1]] = [list[i + 1], list[i]];
      swapped = true;
    }
    if (!swapped) break;
    lay();
  }
  return list;
}

/** The slanted part of a label's line, from where it leaves the label to its point. */
function leaderOf(it: Item, rows: boolean): [number, number, number, number] {
  if (rows) return [Math.min(Math.max(it.ax, it.x + 10), it.x + it.w - 10), it.side < 0 ? it.y + it.h : it.y, it.ax, it.ay];
  return [it.side < 0 ? it.x + it.w + 10 : it.x - 10, it.y + it.h / 2, it.ax, it.ay];
}

/**
 * The room for the machine without what still stands in it (a card in a corner): of the four
 * ways to step around each such thing, the one that leaves the most room.
 */
function clearOf(free: Rect, keep: readonly Rect[]): Rect {
  let out = free;
  for (const k of keep) {
    if (k.x1 <= out.x0 || k.x0 >= out.x1 || k.y1 <= out.y0 || k.y0 >= out.y1) continue;
    const ways: Rect[] = [
      { ...out, y0: k.y1 + ROW },
      { ...out, y1: k.y0 - ROW },
      { ...out, x0: k.x1 + GAP },
      { ...out, x1: k.x0 - GAP },
    ];
    const area = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
    out = ways.reduce((a, b) => (area(b) > area(a) ? b : a));
  }
  return out;
}

/** Whether two segments cross (touching ends do not count). */
function crosses([ax, ay, bx, by]: readonly number[], [cx, cy, dx, dy]: readonly number[]): boolean {
  const turn = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return turn(ax, ay, bx, by, cx, cy) * turn(ax, ay, bx, by, dx, dy) < 0 && turn(cx, cy, dx, dy, ax, ay) * turn(cx, cy, dx, dy, bx, by) < 0;
}
