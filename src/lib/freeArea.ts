import { layout } from './layout';

/**
 * The part of the stage that the interface leaves free, in CSS pixels of the canvas. Read from
 * the real elements, so the 3D framing follows the CSS on every screen shape instead of
 * repeating it. Offsets ignore transforms, so panels that are still fading in measure correctly.
 */
export interface Area {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The free area right now, eased between two layouts. Written by CameraRig, read by whoever labels the machine. */
export const free: Area = { x0: 0, x1: 1, y0: 0, y1: 1 };

/** For studio/ClipRecorder.tsx, which takes its pictures with the camera of the page. */
export const framing = {
  /** A fixed place for the machine, instead of the one measured on the page. */
  fixed: null as Area | null,
  /** The picture shows this many times the view of the stage: more studio around the same machine. */
  beyond: 1,
  /** Width ÷ height of the space the machine takes up, as the camera has just framed it. */
  shape: 1,
};

const box = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el || !el.offsetWidth) return null;
  return { left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight };
};

/** Bottom edge of a text block and right edge of its longest line. */
const lines = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el || !el.offsetWidth) return { right: 0, bottom: 0 };
  const range = document.createRange();
  range.selectNodeContents(el);
  return { right: range.getBoundingClientRect().right, bottom: el.offsetTop + el.offsetHeight };
};

/**
 * Reading layout: the stage is a window of its own. Only the instrument strip lies on it. A
 * phone held sideways can show less of its lower edge while the browser shows its bars, and its
 * camera notch can cover a piece of the right edge.
 */
function measureWindow(W: number, H: number, strip: boolean): Area {
  const seen = Math.min(H, layout.height - layout.bar);
  const hud = strip ? box('.hud') : null;
  const gap = Math.min(16, H * 0.04);
  return { x0: W * 0.035, x1: Math.min(W * 0.965, W - layout.notch - 4), y0: gap, y1: (hud ? Math.min(seen, hud.top - layout.bar) : seen) - gap };
}

/**
 * Landing screen: the places beside and below the lettering where the machine can stand.
 * Long machines fit best under the headline, tall ones next to it; CameraRig takes the
 * place that shows the machine largest.
 */
export function measureIntroAreas(W: number, H: number): Area[] {
  if (framing.fixed) return [framing.fixed];
  if (layout.reading) return [measureWindow(W, H, false)];
  const y1 = (box('.cards')?.top ?? H * 0.75) - 14;
  const top = box('.topbar')?.bottom ?? 64;
  const x1 = (box('.rail')?.left ?? W) - 14;
  const main = lines('.intro__title-main');
  const alt = lines('.intro__title-alt');
  const lede = lines('.intro__lede');
  return [
    { x0: main.right + 24, x1, y0: top + 12, y1 },
    { x0: alt.right + 24, x1, y0: main.bottom + 8, y1 },
    { x0: lede.right + 24, x1, y0: alt.bottom + 10, y1 },
  ].filter((a) => a.x1 - a.x0 > 140 && a.y1 - a.y0 > 60);
}

/**
 * Front page: the panel of the scene on stage scrolls with the page, so only its size counts.
 * On portrait screens it is a sheet at the lower edge (`sheet`). It keeps the place it has
 * while the browser shows its bars, so the machine does not move when they hide.
 */
function measureStoryArea(W: number, H: number, sheet: boolean, scene: string): Area {
  const panel = document.querySelector<HTMLElement>(`[data-scene='${scene}'] .scene__panel`);
  const top = (document.getElementById('home-bar')?.offsetHeight ?? 64) + 12;
  const seen = Math.min(H, layout.height || H);
  if (sheet) return { x0: W * 0.04, x1: W * 0.96, y0: top, y1: seen - (panel?.offsetHeight ?? seen * 0.4) - 16 };
  const right = panel ? panel.getBoundingClientRect().right : W * 0.36;
  // Air on both sides: a machine never touches the words or the edge of the screen.
  return { x0: right + Math.max(34, W * 0.035), x1: W - Math.max(30, W * 0.035, layout.notch + 4), y0: top + 6, y1: seen - Math.max(26, seen * 0.06) };
}

/** @param sheet Front page on a portrait screen. */
export function measureFreeArea(W: number, H: number, sheet: boolean, chapter: number): Area {
  if (framing.fixed) return framing.fixed;
  const scene = document.querySelector<HTMLElement>('.home')?.dataset.playing;
  if (scene) return measureStoryArea(W, H, sheet, scene);
  // Chapter 1 has no instrument strip there: its figures stand in the text right below.
  if (layout.reading) return measureWindow(W, H, chapter > 1);
  const panel = box(`.panel[data-chapter='${chapter}']`);
  return {
    x0: (panel?.right ?? W * 0.36) + 22,
    x1: (box('.rail')?.left ?? W) - 14,
    y0: (box('.topbar')?.bottom ?? 64) + 10,
    y1: (box('.hud')?.top ?? H) - 14,
  };
}
