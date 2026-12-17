/** The same rule as in global.css, for what has to be known before the styles are: which pictures to fetch. */
export const READING_QUERY = '(orientation: portrait), (max-height: 520px), (max-width: 900px)';

/**
 * One document, two ways to show a machine page:
 *
 *   beside    landscape screens with room (laptops, desktops, tablets on their side). The
 *             panels stand fixed next to the machine and fade with the scroll.
 *   reading   phones and portrait tablets. The 3D stage is a window of its own, at the top of
 *             the screen or, on a phone held sideways, on its right. The chapters are ordinary
 *             text that scrolls past it, so nothing lies on top of the machine, no text is cut
 *             off and every switch can be reached with the thumb.
 *
 * Which one applies is decided in global.css (`--reading`), together with the sizes. This
 * module only reads the result, so the 3D framing and the scroll positions always agree with
 * what is on screen.
 */
export const layout = {
  reading: false,
  width: 0,
  /** Height of the screen while the browser shows its bars (100svh). It never changes while scrolling. */
  height: 0,
  /** Lower edge of the top bar. */
  bar: 0,
  /** Line on which a chapter comes to rest: right below the stage, or below the top bar if the stage is beside it. */
  rest: 0,
  /** Strip along the right edge that the camera notch can cover, on a phone held sideways. */
  notch: 0,
};

let probes: { height: HTMLElement; bar: HTMLElement; rest: HTMLElement; notch: HTMLElement } | null = null;

/** CSS lengths can hold anything (svh, env(), clamp()); an empty element turns them into pixels. */
function probe(length: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:absolute;top:0;left:0;width:0;height:${length};visibility:hidden;pointer-events:none`;
  document.body.append(el);
  return el;
}

/** Reads the sizes again. Returns true when the layout or its width has changed. */
export function measureLayout(): boolean {
  probes ??= { height: probe('calc(var(--vh-s) * 100)'), bar: probe('var(--topbar-h)'), rest: probe('var(--rest)'), notch: probe('env(safe-area-inset-right)') };
  const { reading, width } = layout;
  layout.reading = getComputedStyle(document.documentElement).getPropertyValue('--reading').trim() === '1';
  layout.width = window.innerWidth;
  layout.height = probes.height.getBoundingClientRect().height || window.innerHeight;
  layout.bar = probes.bar.getBoundingClientRect().height;
  layout.rest = probes.rest.getBoundingClientRect().height;
  layout.notch = probes.notch.getBoundingClientRect().height;
  return reading !== layout.reading || width !== layout.width;
}
