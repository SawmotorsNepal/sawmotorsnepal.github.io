/**
 * The part of the stage that the interface leaves free, in CSS pixels. Read from the real
 * elements, so the 3D framing follows the CSS on every screen shape instead of repeating it.
 * Offsets ignore transforms, so panels that are still fading in measure correctly.
 */
export interface Area {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A fixed place for the machine, instead of the one measured on the page (ClipRecorder). */
export const framing: { fixed: Area | null } = { fixed: null };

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
 * Landing screen: the places beside and below the lettering where the machine can stand.
 * Long machines fit best under the headline, tall ones next to it; CameraRig takes the
 * place that shows the machine largest.
 */
export function measureIntroAreas(W: number, H: number, sheet: boolean): Area[] {
  if (framing.fixed) return [framing.fixed];
  const y1 = (box('.cards')?.top ?? H * 0.75) - 14;
  if (sheet) return [{ x0: W * 0.04, x1: W * 0.96, y0: (box('.intro__copy')?.bottom ?? H * 0.4) + 10, y1 }];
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

/** Front page: the panel of the scene on stage scrolls with the page, so only its size counts. */
function measureStoryArea(W: number, H: number, sheet: boolean, scene: string): Area {
  const panel = document.querySelector<HTMLElement>(`[data-scene='${scene}'] .scene__panel`);
  const top = (document.getElementById('home-bar')?.offsetHeight ?? 64) + 12;
  if (sheet) return { x0: W * 0.04, x1: W * 0.96, y0: top, y1: H - (panel?.offsetHeight ?? H * 0.4) - 16 };
  const right = panel ? panel.getBoundingClientRect().right : W * 0.36;
  // Air on both sides: a machine never touches the words or the edge of the screen.
  return { x0: right + Math.max(34, W * 0.035), x1: W - Math.max(30, W * 0.035), y0: top + 6, y1: H - Math.max(26, H * 0.06) };
}

/** @param sheet Portrait layout: the panel is a bottom sheet, the readings sit under the top bar. */
export function measureFreeArea(W: number, H: number, sheet: boolean, chapter: number): Area {
  if (framing.fixed) return framing.fixed;
  const scene = document.querySelector<HTMLElement>('.home')?.dataset.playing;
  if (scene) return measureStoryArea(W, H, sheet, scene);
  const bar = box('.topbar');
  const hud = box('.hud');
  const rail = box('.rail');
  const top = bar?.bottom ?? 64;
  if (sheet) {
    const panel = box(`.panel[data-chapter='${chapter}']:not(.is-open)`);
    return {
      x0: W * 0.03,
      x1: W * 0.97,
      // Chapter 1 hides the readings on portrait screens.
      y0: (chapter > 1 ? (hud?.bottom ?? top) : top) + 10,
      y1: (panel ? H - (panel.bottom - panel.top) : H * 0.6) - 10,
    };
  }
  const panel = box(`.panel[data-chapter='${chapter}']`);
  return {
    x0: (panel?.right ?? W * 0.36) + 22,
    x1: (rail?.left ?? W) - 14,
    y0: top + 10,
    y1: (hud?.top ?? H) - 14,
  };
}
