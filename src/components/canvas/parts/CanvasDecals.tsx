import { useMemo } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type BufferGeometry,
  type Texture,
} from 'three';
import { applyMachinePatch } from '../../../shaders/materials';
import { INSTRUMENT_CLUSTER_ITEMS } from '../../../data/machines';
import { LOGO } from '../../../brand/logo';
import { ACE_LOGO } from '../../../brand/aceLogo';
import { whenIdle } from '../../../lib/idle';
import { wake } from '../../../lib/stage';
import { geo } from './geometry';
import { FORMA_ORANGE, makeBatchable } from './MachineMaterials';

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

const MODEL_FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

const chrome = LOGO.chrome.map((c) => ({ path: new Path2D(c.d), y: c.y }));
const faces = LOGO.faces.map((d) => new Path2D(d));
const aceFaces = ACE_LOGO.faces.map((d) => new Path2D(d));

/**
 * The FORMA logo from the leaflets, drawn as vectors `height` pixels tall and centred
 * vertically on `y`.
 */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, align: 'left' | 'center' = 'left') {
  const s = height / LOGO.height;
  const w = LOGO.width * s;
  ctx.save();
  ctx.translate(align === 'center' ? x - w / 2 : x, y - height / 2);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = LOGO.stroke;
  ctx.strokeStyle = LOGO.ink;
  for (const { path, y: span } of chrome) {
    const g = ctx.createLinearGradient(0, span[0], 0, span[1]);
    g.addColorStop(0, '#6d6e71');
    g.addColorStop(0.51, '#ffffff');
    g.addColorStop(1, '#6d6e71');
    ctx.fillStyle = g;
    ctx.fill(path, 'evenodd');
    ctx.stroke(path);
  }
  ctx.fillStyle = LOGO.orange;
  for (const path of faces) {
    ctx.fill(path, 'evenodd');
    ctx.stroke(path);
  }
  ctx.restore();
}

/** The ACE logo in one colour (or a gradient in the logo's own units), `height` pixels tall, centred on (x, y). */
function drawAce(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, color: string | CanvasGradient, outline?: string) {
  const s = height / ACE_LOGO.height;
  ctx.save();
  ctx.translate(x - (ACE_LOGO.width * s) / 2, y - height / 2);
  ctx.scale(s, s);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 34;
    ctx.lineJoin = 'round';
    for (const path of aceFaces) ctx.stroke(path);
  }
  ctx.fillStyle = color;
  for (const path of aceFaces) ctx.fill(path);
  ctx.restore();
}

/** Decal materials by artwork + size. Shared by both sides of a machine and reused
 *  after a product switch, so each artwork is drawn and uploaded once. */
const decals = new Map<string, MeshStandardMaterial>();
let decalOpacity = 0;

/** Fade every decal with the blueprint reveal / x-ray (called once per frame). */
export function setDecalOpacity(opacity: number): void {
  decalOpacity = opacity;
  for (const m of decals.values()) {
    m.opacity = opacity;
    m.visible = opacity > 0.01;
  }
}

/** Artwork of all decals drawn so far, to be sent to the GPU before it is first seen (Stage.tsx). */
export const decalArtwork = (): Texture[] => [...decals.values()].flatMap((m) => m.map ?? []);

/** Every decal shares one shader, so compiling any of them prepares all. */
export const anyDecal = (): MeshStandardMaterial | undefined => decals.values().next().value;

function decalMaterial(id: string, px: number, ph: number, draw: Draw): MeshStandardMaterial {
  const key = `${id}|${px}x${ph}`;
  const hit = decals.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = px;
  c.height = ph;
  draw(c.getContext('2d')!, px, ph);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 16;
  const material = applyMachinePatch(
    new MeshStandardMaterial({
      name: `decal-${id}`,
      map,
      transparent: true,
      opacity: decalOpacity,
      depthWrite: false,
      roughness: 0.45,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    { blueprint: false },
  );
  material.visible = decalOpacity > 0.01;
  makeBatchable(material, ['uv']);
  decals.set(key, material);
  return material;
}

/**
 * Lit decal plane (MeshStandardMaterial + CanvasTexture) so it shades like the
 * paint it sits on. Fades in with the blueprint reveal; polygon offset avoids
 * z-fighting with the panel underneath. `id` names the artwork: two decals with
 * the same id and proportions share one texture and one draw call.
 */
export function CanvasDecal({ id, width, height, px = 1024, draw, geometry }: { id: string; width: number; height: number; px?: number; draw: Draw; geometry?: BufferGeometry }) {
  const ph = Math.max(32, Math.round((px * height) / width));
  return <mesh geometry={geometry ?? geo.plane(width, height)} material={decalMaterial(id, px, ph, draw)} renderOrder={2} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// Decal artwork (matched to the brochure liveries)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Crane boom side, laid out as on the leaflet's side photo: three ticks and an orange
 * square, a black bar that runs behind the hose reel (a real part, see CraneRig), the logo
 * and the model on a black plate, with the capacity marks of the load chart underneath.
 * `marks` run from the boom heel towards the tip (highest capacity first). `tipLeft`
 * mirrors the order for the side where the tip points left. `short` is the lettering of the
 * FEX 360, whose boom has less room: only the orange square stands before the logo.
 */
export function drawBoomLivery(model: string, marks: string[], tipLeft = false, short = false): Draw {
  return (ctx, w, h) => {
    const mid = h * 0.52;
    /** Left edge of an element `width` wide that starts `at` from the heel. */
    const from = (at: number, width: number) => (tipLeft ? w - at - width : at);
    const slanted = (x: number, y: number, width: number, height: number, fill: string) => {
      const lean = height * 0.24;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x + lean, y);
      ctx.lineTo(x + width + lean, y);
      ctx.lineTo(x + width - lean, y + height);
      ctx.lineTo(x - lean, y + height);
      ctx.closePath();
      ctx.fill();
    };
    const barH = h * 0.2;
    const barY = mid - barH * 0.3;
    if (short) slanted(from(w * 0.02, w * 0.075), barY, w * 0.075, barH, FORMA_ORANGE);
    else {
      for (let i = 0; i < 3; i++) slanted(from(w * (0.012 + i * 0.042), w * 0.026), barY, w * 0.026, barH, '#17181a');
      slanted(from(w * 0.146, w * 0.056), barY, w * 0.056, barH, FORMA_ORANGE);
      slanted(from(w * 0.216, w * 0.32), barY, w * 0.32, barH, '#17181a');
    }
    ctx.font = `italic 900 ${h * 0.34}px ${MODEL_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    // The plate closes the row; the logo fills what is left between it and the bar.
    const plateW = ctx.measureText(model).width + h * 0.34;
    const plateAt = w - plateW - h * 0.08;
    const logoAt = w * (short ? 0.13 : 0.556);
    const room = plateAt - logoAt - h * 0.16;
    const logoH = Math.min(h * 0.47, (room * LOGO.height) / LOGO.width);
    drawLogo(ctx, from(logoAt, (logoH * LOGO.width) / LOGO.height), mid, logoH);
    const px = from(plateAt, plateW);
    slanted(px, mid - h * 0.215, plateW, h * 0.43, '#17181a');
    ctx.fillStyle = FORMA_ORANGE;
    ctx.fillText(model, px + plateW / 2, mid + h * 0.02);
    ctx.fillStyle = '#1d1f22';
    ctx.font = `900 ${h * 0.17}px ${MODEL_FONT}`;
    const places = short ? [0.12, 0.26, 0.6, 0.95] : [0.5, 0.585, 0.735, 0.95];
    marks.forEach((m, i) => ctx.fillText(m, from(w * places[i], 0), h * 0.9));
  };
}

/** Three white slanted ticks (black side tanks). */
export const drawTicks: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#e9ebe6';
  for (let i = 0; i < 3; i++) {
    const x = w * (0.08 + i * 0.31);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.07, h * 0.1);
    ctx.lineTo(x + w * 0.28, h * 0.1);
    ctx.lineTo(x + w * 0.21, h * 0.9);
    ctx.lineTo(x, h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
};

/** "4x4" as on the FE cranes: light slanted lettering with a dark edge. */
export const drawFourByFour: Draw = (ctx, w, h) => {
  ctx.font = `italic 900 ${h * 0.9}px "Arial Black", ${MODEL_FONT}`;
  const fit = Math.min(1, (w * 0.9) / ctx.measureText('4x4').width);
  ctx.font = `italic 900 ${h * 0.9 * fit}px "Arial Black", ${MODEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = h * 0.2;
  ctx.strokeStyle = '#1b1c1f';
  ctx.strokeText('4x4', w / 2, h * 0.54);
  const silver = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.9);
  silver.addColorStop(0, '#ffffff');
  silver.addColorStop(0.6, '#e6e8ea');
  silver.addColorStop(1, '#ffffff');
  ctx.fillStyle = silver;
  ctx.fillText('4x4', w / 2, h * 0.54);
};

/** Red and white warning stripes (truck crane: outrigger beams, boom head, hook block). */
export const drawRedWhite: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#f3f1ec';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c9201f';
  // The same stripe width on every plate: five on the height of a beam
  const step = Math.max(h * 0.36, w * 0.09);
  for (let x = -h; x < w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + step * 0.5, 0);
    ctx.lineTo(x + step * 0.5 + h * 0.8, h);
    ctx.lineTo(x + h * 0.8, h);
    ctx.closePath();
    ctx.fill();
  }
};

/** Round hose-reel cover: black disc with the logo across it. */
export const drawReel: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#17181a';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.49, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a3f45';
  ctx.lineWidth = w * 0.02;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.43, 0, Math.PI * 2);
  ctx.stroke();
  drawLogo(ctx, w / 2, h / 2, w * 0.17, 'center');
};

/** Plain wordmark (bumpers, counterweights). */
export const drawWordmark: Draw = (ctx, w, h) => {
  drawLogo(ctx, w / 2, h / 2, Math.min(h * 0.94, (w * 0.98 * LOGO.height) / LOGO.width), 'center');
};

/** Black rounded panel with orange lettering (backhoe hood / boom). */
export function drawPanel(text: string, opts: { vertical?: boolean; logo?: boolean } = {}): Draw {
  return (ctx, w, h) => {
    const r = Math.min(w, h) * 0.12;
    ctx.fillStyle = '#121315';
    ctx.beginPath();
    ctx.moveTo(r + w * 0.04, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w - w * 0.04, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    if (opts.vertical) {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 2);
      if (opts.logo) drawLogo(ctx, 0, 0, w * 0.5, 'center');
      ctx.restore();
      return;
    }
    if (opts.logo) drawLogo(ctx, w / 2, h / 2, Math.min(h * 0.74, (w * 0.86 * LOGO.height) / LOGO.width), 'center');
    else {
      ctx.font = `italic 900 ${Math.min(h * 0.82, (w * 1.5) / Math.max(4, text.length))}px ${MODEL_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = FORMA_ORANGE;
      ctx.fillText(text, w / 2, h / 2);
    }
    ctx.restore();
  };
}

/**
 * Backhoe nameplate: black slanted panel inside a silver frame that is wide at one end,
 * with the logo or the model in orange. `frameRight` puts the wide end on the right, so
 * that it always points forwards on both sides of the machine.
 */
export function drawNameplate(text: string | null, frameRight = false): Draw {
  return (ctx, w, h) => {
    ctx.save();
    if (frameRight) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const lean = h * 0.55;
    const panel = (inset: number, left: number) => {
      ctx.beginPath();
      ctx.moveTo(lean + left * 0.7, inset);
      ctx.quadraticCurveTo(lean + left * 0.7 + h * 0.1, inset, lean + left * 0.7 + h * 0.2, inset);
      ctx.lineTo(w - inset, inset);
      ctx.lineTo(w - inset - lean * 0.45, h - inset);
      ctx.lineTo(left, h - inset);
      ctx.closePath();
    };
    const silver = ctx.createLinearGradient(0, 0, 0, h);
    silver.addColorStop(0, '#f2f4f5');
    silver.addColorStop(0.5, '#a9aeb3');
    silver.addColorStop(1, '#dfe2e4');
    ctx.fillStyle = silver;
    panel(0, 0);
    ctx.fill();
    ctx.fillStyle = '#16181a';
    panel(h * 0.07, h * 0.42);
    ctx.fill();
    ctx.restore();
    const x = w / 2 + (frameRight ? -1 : 1) * h * 0.36;
    const room = w - h * 1.5;
    if (text === null) {
      drawLogo(ctx, x, h / 2, Math.min(h * 0.56, (room * LOGO.height) / LOGO.width), 'center');
      return;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FORMA_ORANGE;
    ctx.font = `900 ${h * 0.6}px ${MODEL_FONT}`;
    const fit = Math.min(1, room / ctx.measureText(text).width);
    ctx.font = `900 ${h * 0.6 * fit}px ${MODEL_FONT}`;
    ctx.fillText(text, x, h * 0.52);
  };
}

/** Logo in one colour (radiator grille, black frames). */
export function drawPlainLogo(color: string): Draw {
  return (ctx, w, h) => {
    const k = Math.min((h * 0.92) / LOGO.height, (w * 0.96) / LOGO.width);
    ctx.translate((w - LOGO.width * k) / 2, (h - LOGO.height * k) / 2);
    ctx.scale(k, k);
    ctx.fillStyle = color;
    for (const path of faces) ctx.fill(path, 'evenodd');
  };
}

/** Model number painted straight onto a panel. */
export function drawModel(text: string, color: string): Draw {
  return (ctx, w, h) => {
    ctx.font = `900 ${h * 0.92}px ${MODEL_FONT}`;
    const fit = Math.min(1, (w * 0.98) / ctx.measureText(text).width);
    ctx.font = `900 ${h * 0.92 * fit}px ${MODEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, h * 0.54);
  };
}

/** Small black plate with white lettering (compactor hood). */
export function drawTag(text: string): Draw {
  return (ctx, w, h) => {
    ctx.fillStyle = '#17181a';
    ctx.fillRect(0, 0, w, h);
    ctx.font = `800 ${h * 0.66}px ${MODEL_FONT}`;
    const fit = Math.min(1, (w * 0.86) / ctx.measureText(text).width);
    ctx.font = `800 ${h * 0.66 * fit}px ${MODEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4f4f1';
    ctx.fillText(text, w / 2, h * 0.54);
  };
}

// ── ACE tractors ──────────────────────────────────────────────────────────────

/** Bright emblem on the radiator grille, or any other one-colour ACE logo. */
export const drawAceLogo = (color: string): Draw => (ctx, w, h) =>
  drawAce(ctx, w / 2, h / 2, Math.min(h * 0.94, (w * 0.98 * ACE_LOGO.height) / ACE_LOGO.width), color);

/** Point of a hood graphic: u from the nose (0) to the dashboard (1), v from top to bottom. `soft` 0 keeps a corner sharp. */
type HoodPoint = readonly [u: number, v: number, soft?: number];

const STENCIL = 'Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Narrow", Arial, sans-serif';

/** Drawing tools in hood coordinates. `noseRight` mirrors the artwork, never the lettering. */
function hoodPen(ctx: CanvasRenderingContext2D, w: number, h: number, noseRight: boolean) {
  const X = (u: number) => (noseRight ? 1 - u : u) * w;
  const Y = (v: number) => v * h;
  /** Closed outline whose corners are rounded halfway to their neighbours. */
  const outline = (points: readonly HoodPoint[]) => {
    const n = points.length;
    ctx.beginPath();
    points.forEach(([u, v, soft = 1], i) => {
      const [au, av] = points[(i - 1 + n) % n];
      const [bu, bv] = points[(i + 1) % n];
      const s = soft / 2;
      const sx = X(u + (au - u) * s);
      const sy = Y(v + (av - v) * s);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      ctx.quadraticCurveTo(X(u), Y(v), X(u + (bu - u) * s), Y(v + (bv - v) * s));
    });
    ctx.closePath();
  };
  const fill = (color: string | CanvasGradient, points: readonly HoodPoint[]) => {
    outline(points);
    ctx.fillStyle = color;
    ctx.fill();
  };
  /** Open line, smooth through its points. */
  const line = (color: string, width: number, points: readonly HoodPoint[]) => {
    ctx.beginPath();
    points.forEach(([u, v], i) => {
      if (i === 0) ctx.moveTo(X(u), Y(v));
      else if (i === points.length - 1) ctx.lineTo(X(u), Y(v));
      else ctx.quadraticCurveTo(X(u), Y(v), (X(u) + X(points[i + 1][0])) / 2, (Y(v) + Y(points[i + 1][1])) / 2);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = width * h;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  /** Black air opening with a fine mesh. */
  const vent = (points: readonly HoodPoint[]) => {
    fill('#141517', points);
    ctx.save();
    outline(points);
    ctx.clip();
    ctx.fillStyle = '#2b2d30';
    const step = h * 0.0135;
    for (let y = 0, row = 0; y < h; y += step, row++) for (let x = (row % 2) * step * 0.5; x < w; x += step) ctx.fillRect(x, y, step * 0.42, step * 0.42);
    ctx.restore();
  };
  /** Red lettering with a white edge and a dark shadow. */
  const label = (text: string, u: number, v: number, size: number, width: number, color: string | CanvasGradient = '#d8202f') => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = `400 ${h * size}px ${STENCIL}`;
    const fit = Math.min(1.12, (w * width) / ctx.measureText(text).width);
    ctx.save();
    ctx.translate(X(u), Y(v));
    ctx.scale(fit, 1);
    ctx.fillStyle = 'rgba(15, 16, 18, 0.85)';
    ctx.fillText(text, h * 0.007, h * 0.008);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = h * 0.013;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  return { X, Y, outline, fill, line, vent, label };
}

/** Panel gap between the top of the hood and its sides. */
const FOLD: readonly HoodPoint[] = [[0.145, 0.311], [0.3, 0.262], [0.45, 0.239], [0.6, 0.227], [0.75, 0.221], [0.85, 0.208], [0.93, 0.172], [0.985, 0.164]];

/**
 * Side of the blue hood, traced from the cover photos: a pearl panel with an orange flash
 * and the model number behind the grille, an arc above it, and a band that sweeps back over
 * the two air openings. The three-cylinder models carry the logo instead of a number, and
 * their name on a plate by the dashboard.
 */
export function drawHoodSide(model: string, big: boolean, four: boolean, noseRight: boolean): Draw {
  return (ctx, w, h) => {
    const { X, Y, fill, line, vent, label } = hoodPen(ctx, w, h, noseRight);
    const pearl = '#ece8df';
    const cyan = '#2d9fdb';
    const flash = ctx.createLinearGradient(0, Y(0.5), 0, Y(0.78));
    flash.addColorStop(0, '#f9ab45');
    flash.addColorStop(1, '#ee7a1a');
    line('rgba(5, 34, 74, 0.5)', 0.005, FOLD);

    // arc over the panel
    fill(pearl, [[0.158, 0.478, 0], [0.19, 0.404], [0.254, 0.338], [0.327, 0.3], [0.436, 0.272], [0.572, 0.258], [0.681, 0.263], [0.785, 0.28, 0], [0.663, 0.285], [0.535, 0.28], [0.436, 0.296], [0.327, 0.327], [0.268, 0.371], [0.224, 0.425], [0.21, 0.472, 0]]);

    // panel behind the grille
    fill(pearl, [[0.152, 0.49, 0], [0.327, 0.446], [0.426, 0.421], [0.5, 0.362, 0.5], [0.511, 0.379, 0.5], [0.43, 0.545], [0.381, 0.618], [0.322, 0.745], [0.24, 0.905], [0.152, 0.945, 0]]);
    fill(cyan, [[0.152, 0.762, 0], [0.19, 0.668, 0], [0.18, 0.778, 0.4], [0.236, 0.738], [0.322, 0.598, 0], [0.325, 0.69, 0.3], [0.29, 0.77], [0.227, 0.872], [0.152, 0.905, 0]]);
    fill(flash, [[0.179, 0.782, 0], [0.198, 0.668, 0], [0.286, 0.634], [0.322, 0.53, 0], [0.325, 0.597, 0], [0.24, 0.736]]);
    line('#1b1c1e', 0.004, [[0.232, 0.744], [0.328, 0.56]]);
    line('#1b1c1e', 0.003, [[0.262, 0.674], [0.312, 0.53]]);
    vent([[0.341, 0.458], [0.454, 0.41, 0.6], [0.482, 0.403, 0.5], [0.474, 0.43, 0.6], [0.344, 0.666, 0.4], [0.325, 0.674, 0.5], [0.322, 0.528], [0.327, 0.478]]);

    // band over the second opening
    fill(pearl, [[0.465, 0.546, 0.6], [0.499, 0.466], [0.535, 0.4], [0.566, 0.379], [0.612, 0.376], [0.799, 0.376], [0.972, 0.376, 0.1], [0.963, 0.563, 0.1], [0.799, 0.555], [0.59, 0.54], [0.535, 0.532], [0.474, 0.562, 0.6]]);
    vent([[0.5, 0.51, 0.5], [0.522, 0.438], [0.564, 0.402], [0.626, 0.404, 0.25], [0.627, 0.524, 0.25], [0.515, 0.518, 0.5]]);
    fill(cyan, [[0.633, 0.404, 0], [0.717, 0.402], [0.84, 0.424], [0.97, 0.43, 0], [0.97, 0.462, 0], [0.84, 0.46], [0.753, 0.443], [0.633, 0.436, 0]]);
    fill(flash, [[0.632, 0.48, 0], [0.694, 0.457], [0.755, 0.47, 0], [0.716, 0.546, 0], [0.63, 0.54, 0], [0.685, 0.49]]);
    line('#1b1c1e', 0.0035, [[0.646, 0.532], [0.694, 0.484], [0.738, 0.478]]);

    if (big) {
      label(model, 0.238, four ? 0.597 : 0.615, 0.1, 0.1);
      if (four) {
        ctx.font = `400 ${h * 0.054}px ${STENCIL}`;
        ctx.lineWidth = h * 0.01;
        ctx.strokeStyle = pearl;
        ctx.strokeText('4WD', X(0.264), Y(0.676));
        ctx.fillStyle = '#17181a';
        ctx.fillText('4WD', X(0.264), Y(0.676));
      }
      drawAce(ctx, X(0.888), Y(0.466), h * 0.098, ACE_LOGO.red, '#ffffff');
    } else {
      drawAce(ctx, X(0.232), Y(0.585), h * 0.088, ACE_LOGO.red);
      drawAce(ctx, X(0.715), Y(0.466), h * 0.088, ACE_LOGO.red, '#ffffff');
      ctx.fillStyle = '#17181a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${h * 0.088}px ${STENCIL}`;
      const text = `DI-${model} NG`;
      const fit = Math.min(1, (w * 0.142) / ctx.measureText(text).width);
      ctx.save();
      ctx.translate(X(0.885), Y(0.474));
      ctx.scale(fit, 1);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  };
}

/** Panel gap of the two light NG tractors, and the bright bead along the lower edge of their hood. */
const FOLD_305: readonly HoodPoint[] = [[0.081, 0.355], [0.141, 0.31], [0.248, 0.264], [0.354, 0.241], [0.495, 0.23], [0.6, 0.234], [0.718, 0.231], [0.813, 0.202], [0.919, 0.126], [0.985, 0.097]];
const FOLD_854: readonly HoodPoint[] = [[0.064, 0.29], [0.141, 0.241], [0.248, 0.187], [0.396, 0.164], [0.566, 0.157], [0.736, 0.169], [0.835, 0.154], [0.919, 0.103], [0.985, 0.045]];
const BEAD = 'rgba(158, 206, 248, 0.6)';

/** DI 305 NG, traced from the leaflet photo: white panel with the red name, and a band with the logo on the tank. */
export const drawHood305 = (noseRight: boolean): Draw => (ctx, w, h) => {
  const { X, Y, fill, line, vent, label } = hoodPen(ctx, w, h, noseRight);
  const white = '#eef2f6';
  const cyan = '#56a9e2';
  const flash = ctx.createLinearGradient(0, Y(0.68), 0, Y(0.85));
  flash.addColorStop(0, '#fbeadf');
  flash.addColorStop(0.45, '#f5ab6c');
  flash.addColorStop(1, '#ee7d22');
  const spark = ctx.createLinearGradient(X(0.55), 0, X(0.68), 0);
  spark.addColorStop(0, '#fbeadf');
  spark.addColorStop(1, '#f08a35');
  line('rgba(5, 34, 74, 0.5)', 0.005, FOLD_305);
  line(BEAD, 0.007, [[0.141, 0.929], [0.212, 0.952], [0.272, 0.917], [0.332, 0.83], [0.396, 0.715], [0.467, 0.611], [0.537, 0.574], [0.636, 0.585], [0.845, 0.585]]);

  // panel behind the grille
  fill(white, [[0.17, 0.501, 0], [0.283, 0.487], [0.396, 0.453], [0.467, 0.415], [0.525, 0.392, 0.5], [0.529, 0.409, 0.5], [0.495, 0.485], [0.453, 0.58], [0.396, 0.703], [0.354, 0.787], [0.304, 0.863], [0.255, 0.915], [0.212, 0.937], [0.158, 0.941, 0], [0.164, 0.807]]);
  fill(cyan, [[0.165, 0.788, 0], [0.19, 0.733], [0.207, 0.706, 0], [0.195, 0.784], [0.187, 0.843, 0], [0.233, 0.81], [0.322, 0.706, 0], [0.327, 0.723], [0.311, 0.788], [0.272, 0.862], [0.219, 0.894], [0.16, 0.899, 0]]);
  fill(flash, [[0.187, 0.847, 0], [0.197, 0.773], [0.212, 0.712, 0], [0.244, 0.695, 0], [0.311, 0.69, 0], [0.231, 0.788, 0], [0.244, 0.785], [0.322, 0.7, 0], [0.32, 0.727], [0.233, 0.816]]);
  line('rgba(120, 60, 30, 0.8)', 0.003, [[0.315, 0.605], [0.272, 0.697], [0.231, 0.784]]);
  vent([[0.489, 0.435, 0.4], [0.495, 0.449, 0.4], [0.453, 0.539], [0.332, 0.769, 0.4], [0.324, 0.767, 0.4], [0.325, 0.599], [0.335, 0.537], [0.368, 0.492], [0.424, 0.466]]);
  label('DI-305 NG', 0.2475, 0.664, 0.072, 0.15);

  // band over the tank
  fill(white, [[0.478, 0.599, 0.5], [0.488, 0.562], [0.525, 0.478], [0.566, 0.423], [0.615, 0.398], [0.658, 0.398, 0], [0.941, 0.398, 0], [0.92, 0.551, 0], [0.665, 0.553, 0], [0.626, 0.559], [0.559, 0.57], [0.509, 0.593], [0.485, 0.603, 0.5]]);
  fill(cyan, [[0.498, 0.574, 0], [0.537, 0.519], [0.587, 0.47], [0.636, 0.443], [0.679, 0.437, 0], [0.679, 0.461, 0], [0.636, 0.473], [0.587, 0.507], [0.545, 0.55], [0.52, 0.58, 0]]);
  fill(cyan, [[0.545, 0.57, 0], [0.58, 0.531], [0.636, 0.498], [0.693, 0.485, 0], [0.693, 0.501, 0], [0.636, 0.522], [0.594, 0.55], [0.573, 0.565, 0]]);
  fill(spark, [[0.552, 0.565, 0], [0.58, 0.541], [0.627, 0.513, 0], [0.679, 0.519, 0], [0.627, 0.545], [0.587, 0.559]]);
  fill('#9fd0f0', [[0.679, 0.417, 0], [0.741, 0.421, 0], [0.728, 0.443, 0], [0.679, 0.44, 0]]);
  fill('#9fd0f0', [[0.679, 0.452, 0], [0.733, 0.455, 0], [0.716, 0.481, 0], [0.679, 0.476, 0]]);
  drawAce(ctx, X(0.819), Y(0.477), h * 0.104, ACE_LOGO.red, '#ffffff');
};

/** DI 854 NG, traced from the leaflet photo: white arc, yellow stripe, large red logo in front. */
export const drawHood854 = (noseRight: boolean): Draw => (ctx, w, h) => {
  const { X, Y, fill, line, vent } = hoodPen(ctx, w, h, noseRight);
  const white = '#eef1f3';
  /** Yellow that fades to white in its middle and comes back. */
  const gold = ctx.createLinearGradient(X(0.3), Y(0.45), X(0.2), Y(0.9));
  gold.addColorStop(0, '#f5a81a');
  gold.addColorStop(0.38, '#f7b63c');
  gold.addColorStop(0.52, '#fdf3df');
  gold.addColorStop(0.68, '#f6ad25');
  gold.addColorStop(1, '#f5a81a');
  const band = ctx.createLinearGradient(X(0.63), 0, X(0.985), 0);
  band.addColorStop(0, '#f5a81a');
  band.addColorStop(0.16, '#fdf3df');
  band.addColorStop(0.34, '#f5a81a');
  band.addColorStop(1, '#f5a81a');
  line('rgba(5, 34, 74, 0.5)', 0.005, FOLD_854);
  line(BEAD, 0.008, [[0.106, 0.923], [0.185, 0.926], [0.248, 0.883], [0.318, 0.761], [0.396, 0.646], [0.481, 0.556], [0.566, 0.522], [0.707, 0.527], [0.87, 0.527]]);
  fill(white, [[0.151, 0.447, 0], [0.151, 0.397], [0.173, 0.325], [0.219, 0.264], [0.297, 0.218], [0.396, 0.204], [0.495, 0.205], [0.737, 0.224, 0], [0.737, 0.236, 0], [0.601, 0.236], [0.495, 0.241], [0.396, 0.254], [0.311, 0.28], [0.255, 0.326], [0.228, 0.386], [0.223, 0.437, 0]]);

  // panel behind the grille
  fill(white, [[0.146, 0.455, 0], [0.223, 0.443], [0.311, 0.409], [0.396, 0.366], [0.453, 0.332], [0.477, 0.326, 0.5], [0.482, 0.339, 0.5], [0.467, 0.394], [0.424, 0.489], [0.368, 0.605], [0.332, 0.687], [0.283, 0.81], [0.24, 0.862], [0.198, 0.888], [0.132, 0.899, 0], [0.139, 0.669]]);
  fill('#c6ccd2', [[0.248, 0.761, 0], [0.267, 0.715], [0.289, 0.694, 0], [0.286, 0.727, 0], [0.263, 0.761], [0.248, 0.795, 0]]);
  fill(gold, [[0.477, 0.332, 0], [0.478, 0.351, 0], [0.424, 0.386], [0.354, 0.44], [0.307, 0.479], [0.291, 0.519], [0.286, 0.593], [0.255, 0.632], [0.244, 0.715], [0.23, 0.863, 0], [0.154, 0.889, 0], [0.17, 0.7], [0.19, 0.623], [0.212, 0.562], [0.244, 0.485], [0.301, 0.452], [0.354, 0.418], [0.424, 0.365]]);
  line('#1f57a8', 0.014, [[0.253, 0.623], [0.245, 0.746], [0.235, 0.859]]);
  vent([[0.453, 0.372, 0.4], [0.45, 0.391, 0.4], [0.417, 0.473], [0.354, 0.605], [0.3, 0.72, 0.5], [0.287, 0.716, 0.4], [0.29, 0.593], [0.297, 0.485], [0.313, 0.453]]);
  fill('#15171a', [[0.461, 0.391, 0], [0.444, 0.403], [0.429, 0.455], [0.388, 0.525, 0], [0.407, 0.51], [0.435, 0.467]]);
  drawAce(ctx, X(0.219), Y(0.578), h * 0.13, ACE_LOGO.red, '#ffffff');

  // band from the second opening to the tank
  fill(white, [[0.431, 0.544, 0.5], [0.436, 0.51], [0.467, 0.421], [0.509, 0.354], [0.559, 0.331], [0.622, 0.328], [0.987, 0.328, 0], [0.967, 0.484, 0], [0.764, 0.495], [0.622, 0.492], [0.537, 0.489], [0.488, 0.518], [0.454, 0.551], [0.436, 0.556, 0.5]]);
  vent([[0.468, 0.49, 0.3], [0.488, 0.426], [0.53, 0.363], [0.566, 0.349], [0.608, 0.352, 0.3], [0.608, 0.453, 0.3], [0.537, 0.463], [0.488, 0.487]]);
  fill('#15171a', [[0.612, 0.398, 0], [0.636, 0.363], [0.679, 0.349], [0.723, 0.363, 0], [0.709, 0.388, 0], [0.665, 0.378], [0.626, 0.394]]);
  fill(band, [[0.625, 0.49, 0], [0.693, 0.43], [0.75, 0.377], [0.792, 0.366], [0.985, 0.363, 0], [0.983, 0.378, 0], [0.799, 0.386], [0.757, 0.401], [0.714, 0.44], [0.673, 0.492, 0]]);
  fill('#1f6cc0', [[0.581, 0.489, 0], [0.622, 0.461], [0.672, 0.409], [0.736, 0.358], [0.792, 0.349], [0.987, 0.348, 0], [0.985, 0.362, 0], [0.792, 0.363], [0.75, 0.372], [0.693, 0.426], [0.624, 0.492, 0]]);
  drawAce(ctx, X(0.9), Y(0.428), h * 0.112, ACE_LOGO.red, '#ffffff');

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `400 ${h * 0.082}px ${STENCIL}`;
  ctx.translate(X(0.928), Y(0.262));
  ctx.scale(Math.min(1, (w * 0.1) / ctx.measureText('DI-854').width), 1);
  ctx.strokeStyle = 'rgba(238, 241, 243, 0.85)';
  ctx.lineWidth = h * 0.012;
  ctx.strokeText('DI-854', 0, 0);
  ctx.fillStyle = '#17181a';
  ctx.fillText('DI-854', 0, 0);
  ctx.restore();
};

/** Round emblem between the lamps of the DI 854 NG. */
export const drawEmblem: Draw = (ctx, w, h) => {
  const r = Math.min(w, h) / 2;
  ctx.translate(w / 2, h / 2);
  const face = ctx.createLinearGradient(0, -r, 0, r);
  face.addColorStop(0, '#f2f5f7');
  face.addColorStop(1, '#a9b1b8');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6d757c';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `900 ${r * 0.82}px ${MODEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5b636a';
  ctx.fillText('NG', 0, r * 0.06, r * 1.3);
};

/** ACE 100: royal blue panel with yellow lines, white logo, red number and a flame above it. */
export function drawHood100(noseRight: boolean): Draw {
  return (ctx, w, h) => {
    const { X, Y, outline, fill, line, vent, label } = hoodPen(ctx, w, h, noseRight);
    const royal = '#2a38b8';
    const yellow = '#f6dc1e';
    line('rgba(5, 34, 74, 0.5)', 0.005, FOLD);
    const dots = (points: readonly HoodPoint[]) => {
      ctx.save();
      outline(points);
      ctx.clip();
      ctx.fillStyle = '#e9edf2';
      const step = h * 0.0215;
      for (let y = 0, row = 0; y < h; y += step, row++) for (let x = (row % 2) * step * 0.5; x < w; x += step) ctx.fillRect(x, y, step * 0.6, step * 0.5);
      ctx.restore();
    };
    // panel behind the grille, with its dotted edge
    fill(royal, [[0.152, 0.47, 0], [0.25, 0.452], [0.33, 0.41, 0.6], [0.352, 0.43], [0.33, 0.6], [0.262, 0.75], [0.152, 0.83, 0]]);
    dots([[0.262, 0.45, 0], [0.32, 0.43, 0], [0.31, 0.56], [0.272, 0.66, 0], [0.25, 0.6, 0]]);
    vent([[0.36, 0.455], [0.43, 0.385, 0.6], [0.464, 0.37, 0.5], [0.462, 0.402, 0.6], [0.39, 0.58], [0.333, 0.7, 0.5], [0.318, 0.69, 0.5], [0.342, 0.56]]);
    line(yellow, 0.022, [[0.425, 0.366], [0.356, 0.44], [0.334, 0.56], [0.29, 0.68], [0.22, 0.79], [0.152, 0.83]]);
    line(yellow, 0.015, [[0.486, 0.362], [0.425, 0.55], [0.363, 0.67], [0.302, 0.79], [0.235, 0.885], [0.152, 0.915]]);
    line(royal, 0.007, [[0.494, 0.38], [0.435, 0.552], [0.373, 0.678], [0.312, 0.8], [0.24, 0.902], [0.152, 0.935]]);
    // band over the second opening
    fill(royal, [[0.505, 0.545, 0.4], [0.53, 0.43], [0.58, 0.372], [0.66, 0.364], [0.972, 0.364, 0.1], [0.965, 0.56, 0.1], [0.66, 0.552], [0.56, 0.54]]);
    vent([[0.53, 0.525, 0.5], [0.552, 0.44], [0.59, 0.398], [0.662, 0.394, 0.25], [0.664, 0.53, 0.25]]);
    dots([[0.7, 0.4, 0], [0.87, 0.4, 0], [0.87, 0.47, 0], [0.7, 0.47, 0]]);
    fill(yellow, [[0.684, 0.54, 0], [0.72, 0.5], [0.8, 0.478], [0.965, 0.478, 0], [0.965, 0.51, 0], [0.82, 0.51], [0.76, 0.545, 0]]);
    line(yellow, 0.012, [[0.494, 0.552], [0.518, 0.44], [0.572, 0.366], [0.655, 0.35]]);
    // flame above the panel
    const flame = ctx.createLinearGradient(X(0.56), 0, X(0.2), 0);
    flame.addColorStop(0, '#f3ead0');
    flame.addColorStop(0.55, '#f2c25a');
    flame.addColorStop(1, '#ea5a2a');
    ctx.save();
    fill(flame, [[0.565, 0.302, 0], [0.47, 0.326], [0.4, 0.39], [0.35, 0.41], [0.3, 0.375], [0.215, 0.405, 0], [0.28, 0.4], [0.35, 0.43], [0.41, 0.41], [0.47, 0.345]]);
    fill('#eef1f4', [[0.5, 0.27, 0], [0.44, 0.282], [0.39, 0.3], [0.345, 0.285, 0], [0.4, 0.315], [0.45, 0.3]]);
    fill('#c9d2da', [[0.49, 0.3, 0], [0.43, 0.315], [0.38, 0.34], [0.33, 0.322, 0], [0.39, 0.352], [0.44, 0.332]]);
    ctx.restore();

    drawAce(ctx, X(0.205), Y(0.6), h * 0.082, '#eef1f4');
    label('100', 0.205, 0.705, 0.085, 0.09);
    drawAce(ctx, X(0.9), Y(0.438), h * 0.058, '#eef1f4');
  };
}

/** Head lamp: fluted lens over a chrome reflector, set back in a dark frame. Drawn for the right-hand lamp of the pair. */
export const drawHeadLamp: Draw = (ctx, w, h) => {
  const frame = ctx.createLinearGradient(0, 0, 0, h);
  frame.addColorStop(0, '#26282b');
  frame.addColorStop(1, '#85898c');
  ctx.fillStyle = frame;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, w * 0.1);
  ctx.fill();
  const m = w * 0.07;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(m, m * 1.25, w - 2 * m, h - 2.1 * m, w * 0.07);
  ctx.clip();
  const bowl = ctx.createRadialGradient(w * 0.5, h * 0.52, w * 0.04, w * 0.5, h * 0.52, w * 0.62);
  bowl.addColorStop(0, '#ffffff');
  bowl.addColorStop(0.16, '#fffbe9');
  bowl.addColorStop(0.36, '#cfd5d8');
  bowl.addColorStop(0.62, '#8d959a');
  bowl.addColorStop(1, '#4a5054');
  ctx.fillStyle = bowl;
  ctx.fillRect(0, 0, w, h);
  // reflector facets above and below the bulb, flutes of the lens over everything
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fillRect(0, h * 0.2, w, h * 0.1);
  ctx.fillStyle = 'rgba(20, 24, 28, 0.3)';
  ctx.fillRect(0, h * 0.74, w, h * 0.16);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = m + ((w - 2 * m) * i) / n;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, 0, w * 0.011, h);
    ctx.fillStyle = 'rgba(25, 30, 34, 0.2)';
    ctx.fillRect(x + w * 0.016, 0, w * 0.011, h);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, h * 0.3);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h * 0.3);
  ctx.restore();
};

/** Logo plate on the grille: silver letters on black, orange ones on the ACE 100. */
export const drawBadge = (color: 'silver' | 'orange'): Draw => (ctx, w, h) => {
  ctx.fillStyle = '#0f1012';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#3a3d41';
  ctx.lineWidth = h * 0.03;
  ctx.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06);
  let ink: string | CanvasGradient = ACE_LOGO.orange;
  if (color === 'silver') {
    ink = ctx.createLinearGradient(0, 0, 0, ACE_LOGO.height); // in the units of the logo, see drawAce
    ink.addColorStop(0, '#f6f6f3');
    ink.addColorStop(0.5, '#b9b6ac');
    ink.addColorStop(1, '#e9e7e0');
  }
  drawAce(ctx, w / 2, h / 2, h * 0.66, ink);
};

/** Raised lettering on a tyre: the size code, as it is moulded into the sidewall. */
export const drawTyreSize = (size: string): Draw => (ctx, w, h) => {
  ctx.font = `700 ${h * 0.66}px ${MODEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${h * 0.12}px`;
  // Light from above catches the upper edges of the letters.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillText(size, w / 2, h * 0.565);
  ctx.fillStyle = '#5d5f62';
  ctx.fillText(size, w / 2, h * 0.53);
};

/** VEER 3000: white script name beside the cowl. */
export const drawVeer: Draw = (ctx, w, h) => {
  ctx.font = `italic 900 ${h * 0.8}px ${MODEL_FONT}`;
  const fit = Math.min(1, (w * 0.94) / ctx.measureText('VEER 3000').width);
  ctx.font = `italic 900 ${h * 0.8 * fit}px ${MODEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = h * 0.12;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1a1c1f';
  ctx.strokeText('VEER 3000', w / 2, h * 0.54);
  ctx.fillStyle = '#f4f6f7';
  ctx.fillText('VEER 3000', w / 2, h * 0.54);
};

/** Slow-moving-vehicle emblem: orange triangle with a red rim. */
export const drawSmv: Draw = (ctx, w, h) => {
  const triangle = (inset: number, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(w / 2, h * inset * 1.6);
    ctx.lineTo(w * (1 - inset), h * (1 - inset * 0.8));
    ctx.lineTo(w * inset, h * (1 - inset * 0.8));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  triangle(0.01, '#c4161c');
  triangle(0.13, '#ff7a1a');
};

/** Yellow safety sticker with a black pictogram field. */
export const drawWarning: Draw = (ctx, w, h) => {
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#17181a';
  ctx.lineWidth = w * 0.06;
  ctx.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.14);
  ctx.lineTo(w * 0.82, h * 0.52);
  ctx.lineTo(w * 0.18, h * 0.52);
  ctx.closePath();
  ctx.fillStyle = '#17181a';
  ctx.fill();
  for (let i = 0; i < 3; i++) ctx.fillRect(w * 0.2, h * (0.62 + i * 0.1), w * 0.6, h * 0.045);
};

/** White lettering on the door of the air-conditioned cab (FE 250 cover). */
export const drawAcCabin: Draw = (ctx, w, h) => {
  ctx.font = `italic 900 ${h * 0.8}px ${MODEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#eceee9';
  ctx.fillText('AC CABIN', w / 2, h * 0.54, w * 0.98);
};

/** Small black stencil text (e.g. "0.8T" on the auxiliary sheave plate). */
export function drawStencil(text: string): Draw {
  return (ctx, w, h) => {
    ctx.font = `900 ${h * 0.82}px ${MODEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.08, h * 0.1, w * 0.84, h * 0.8);
    ctx.fillStyle = '#141517';
    ctx.fillText(text, w / 2, h / 2 + h * 0.03);
  };
}

/** Digital instrument cluster face — lists exactly the items in the spec sheet. */
export function InstrumentCluster({ width = 0.46, height = 0.2, face = 'forma' }: { width?: number; height?: number; face?: ClusterFace }) {
  const material = useMemo(() => clusterMaterial(face), [face]);
  return <mesh material={material} geometry={geo.plane(width, height)} />;
}

type ClusterFace = 'forma' | 'ace';
const clusters = new Map<ClusterFace, MeshBasicMaterial>();

/** Dark until its face is drawn in idle time: it is only looked at closely in Chapter 5. */
function clusterMaterial(face: ClusterFace): MeshBasicMaterial {
  const made = clusters.get(face);
  if (made) return made;
  const blank = document.createElement('canvas');
  blank.width = blank.height = 4;
  const ctx = blank.getContext('2d')!;
  ctx.fillStyle = '#050607';
  ctx.fillRect(0, 0, 4, 4);
  const map = new CanvasTexture(blank);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 16;
  whenIdle([
    () => {
      map.dispose(); // the GPU copy has the size of the blank
      map.image = face === 'ace' ? drawTractorCluster() : drawCluster();
      map.needsUpdate = true;
      wake();
    },
  ]);
  const cluster = new MeshBasicMaterial({ map, side: DoubleSide, toneMapped: false });
  clusters.set(face, cluster);
  return cluster;
}

function drawCluster(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 668;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  // oval housing (brochure: oval cluster, two dials, centre display)
  ctx.fillStyle = '#050607';
  ctx.fillRect(0, 0, 768, 334);
  ctx.fillStyle = '#0c1115';
  ctx.beginPath();
  ctx.ellipse(384, 167, 374, 160, 0, 0, Math.PI * 2);
  ctx.fill();
  const dial = (cx: number, label: string, color: string) => {
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#18242c';
    ctx.beginPath();
    ctx.arc(cx, 160, 78, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, 160, 78, Math.PI * 0.8, Math.PI * 1.35);
    ctx.stroke();
    ctx.fillStyle = '#ff3b2f';
    ctx.save();
    ctx.translate(cx, 160);
    ctx.rotate(Math.PI * 1.35);
    ctx.fillRect(0, -3, 62, 6);
    ctx.restore();
    ctx.fillStyle = '#a8d8ee';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, 205);
  };
  dial(150, 'RPM', '#36c6ff');
  dial(618, 'km/h', FORMA_ORANGE);
  // centre display
  ctx.fillStyle = '#c9d6b8';
  ctx.fillRect(270, 70, 228, 150);
  ctx.fillStyle = '#26301f';
  ctx.font = '700 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  const items = INSTRUMENT_CLUSTER_ITEMS.filter((i) => i !== 'Engine RPM' && i !== 'Speedometer');
  items.forEach((label, i) => ctx.fillText(label.toUpperCase(), 282, 92 + i * 19));
  // telltale LEDs
  ['#3ddc84', '#3ddc84', '#ffb400', '#36c6ff', '#3ddc84'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(318 + i * 34, 252, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  drawLogo(ctx, 384, 42, 26, 'center');
  return c;
}

/** Tractor dashboard: engine speed and the fuel gauge that the leaflets list. */
function drawTractorCluster(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 668;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = '#050607';
  ctx.fillRect(0, 0, 768, 334);
  ctx.fillStyle = '#11161a';
  ctx.beginPath();
  ctx.roundRect(8, 8, 752, 318, 60);
  ctx.fill();
  const dial = (cx: number, radius: number, label: string, marks: readonly string[], at: number) => {
    const from = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    ctx.fillStyle = '#07090b';
    ctx.beginPath();
    ctx.arc(cx, 168, radius + 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8edf0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 168, radius, from, from + sweep);
    ctx.stroke();
    ctx.fillStyle = '#e8edf0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 21px Arial, sans-serif';
    marks.forEach((m, i) => {
      const a = from + (sweep * i) / (marks.length - 1);
      ctx.fillText(m, cx + Math.cos(a) * (radius - 26), 168 + Math.sin(a) * (radius - 26));
    });
    ctx.font = '700 17px Arial, sans-serif';
    ctx.fillStyle = '#9fb0ba';
    ctx.fillText(label, cx, 168 + radius * 0.5);
    ctx.save();
    ctx.translate(cx, 168);
    ctx.rotate(from + sweep * at);
    ctx.fillStyle = '#ff5a1f';
    ctx.fillRect(-12, -3, radius - 14, 6);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, 168, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#c9d1d6';
    ctx.fill();
  };
  dial(250, 126, 'RPM x 100', ['0', '5', '10', '15', '20', '25', '30'], 0.5);
  dial(560, 92, 'FUEL', ['E', '1/2', 'F'], 0.72);
  drawAce(ctx, 405, 40, 26, ACE_LOGO.orange);
  return c;
}
