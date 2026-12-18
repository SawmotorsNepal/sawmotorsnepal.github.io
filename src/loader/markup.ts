// With file extensions: vite.config.ts loads this file too, outside the bundler.
import { SAW_PARTS, SAW_TONES, SAW_VIEWBOX, type SawAttrs, type SawNode } from '../brand/sawLogo.ts';
import { COMPANY } from '../data/company.ts';

/**
 * The loading screen's HTML and the rules that depend on the logo, written at build time by
 * vite.loader.ts. Styles in loader.css, behaviour in loader.js.
 */

type Ink = keyof typeof SAW_TONES;

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * One ink of the logo as an SVG picture whose opaque pixels are that ink's silhouette, for a
 * CSS mask. Drawn in the logo's own order: where the other ink lies on top, it cuts this one,
 * so the arms stand apart from the S and the stripes from the W.
 */
function silhouette(ink: Ink): string {
  const mine = new Set<string>(SAW_TONES[ink]);
  const paint = (value: string | number) => (value === 'none' ? 'none' : mine.has(String(value)) ? '#fff' : '#000');
  const attrs = (a: SawAttrs = {}) =>
    Object.entries(a)
      .map(([name, value]) => ` ${kebab(name)}="${name === 'fill' || name === 'stroke' ? paint(value) : value}"`)
      .join('');
  const node = (n: SawNode): string => `<${n.tag}${attrs(n.attrs)}${n.children ? `>${n.children.map(node).join('')}</${n.tag}>` : '/>'}`;
  const { x, y, width, height } = SAW_VIEWBOX;
  const box = `x="${x}" y="${y}" width="${width}" height="${height}"`;
  const parts = SAW_PARTS.map((part) => `<g${attrs(part.attrs)}>${part.children.map(node).join('')}</g>`).join('');
  // A mask element works by luminance, a CSS mask by opacity: the inner mask turns one into the other.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}"><mask id="m"><rect ${box} fill="#000"/>${parts}</mask><rect ${box} fill="#fff" mask="url(#m)"/></svg>`;
}

/** Two crests in one tile, filled below the line. */
const WAVE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 10" preserveAspectRatio="none"><path d="M0 5C16.5 1 33.5 1 50 5S83.5 9 100 5S133.5 1 150 5S183.5 9 200 5V10H0Z"/></svg>';

const dataUrl = (svg: string) => `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;

/** Rules that carry the pictures; they follow loader.css. */
export const loaderRules = () =>
  `.ldr__ink--dark{--shape:${dataUrl(silhouette('dark'))}}` + `.ldr__ink--gold{--shape:${dataUrl(silhouette('gold'))}}` + `.ldr{--wave-shape:${dataUrl(WAVE)}}`;

/** Without a viewBox, so strokes are in pixels; `pathLength` makes the dashes the same on every size. */
const circle = (extra = '') => `<svg><circle cx="50%" cy="50%" r="50%"${extra}/></svg>`;

const ring = (n: number, dashes?: string) => `<div class="ldr__ring ldr__ring--${n}">${circle(dashes ? ` pathLength="360" stroke-dasharray="${dashes}"` : '')}</div>`;

const ink = (name: Ink) => `<div class="ldr__ink ldr__ink--${name}"><div class="ldr__liquid"></div></div>`;

/** Put in front of the page. Its script follows it at once, so the count starts with the first paint. */
export const loaderMarkup = () =>
  [
    `<div id="saw-loader" class="ldr" role="progressbar" aria-label="Loading ${COMPANY.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">`,
    `<div class="ldr__clip" aria-hidden="true">`,
    `<div class="ldr__glow"></div>`,
    `<div class="ldr__stage">`,
    ring(1),
    ring(2, '0.7 2.3'),
    ring(3, '5 4'),
    ring(4),
    ring(5, '1.2 6.8'),
    `<div class="ldr__gauge">${circle(' class="ldr__arc" pathLength="100"')}<div class="ldr__tip"></div></div>`,
    `<div class="ldr__mark">${ink('dark')}${ink('gold')}</div>`,
    `<p class="ldr__count"><span class="ldr__num">0</span><span class="ldr__pct">%</span></p>`,
    `</div>`,
    `<p class="ldr__motto">${COMPANY.motto}</p>`,
    `</div>`,
    `</div>`,
  ].join('');
