/**
 * SAW Motors logo, redrawn as vector art from the picture on the company's earlier page.
 * One drawing for two uses: `components/ui/SawLogo.tsx` renders it on the site, and the
 * loading screen (`src/loader`) cuts its two silhouettes from it at build time.
 *
 * Attribute names are React's (camelCase); `src/loader/mark.ts` writes them as SVG.
 */
export const SAW_COLORS = {
  navy: '#0d0757',
  ink: '#0a0524',
  light: '#ffcb45',
  lower: '#ffb12c',
  edge: '#b87a06',
  line: '#fdb91f',
} as const;

const { navy: NAVY, ink: INK, light: LIGHT, lower: LOWER, edge: EDGE, line: LINE } = SAW_COLORS;

/** The two inks of the logo: dark letters (navy, ink) and the gold arms, rivets and stripes. */
export const SAW_TONES = { dark: [NAVY, INK], gold: [LIGHT, LOWER, EDGE, LINE] } as const;

export const SAW_VIEWBOX = { x: 60, y: 34, width: 1220, height: 548 } as const;

export type SawAttrs = Readonly<Record<string, string | number>>;

export interface SawNode {
  tag: 'g' | 'path' | 'circle' | 'rect';
  attrs: SawAttrs;
  children?: readonly SawNode[];
}

/** One part of the logo; `name` gives its class `saw__<name>`, which the entrance in home.css moves. */
export interface SawPart {
  name: string;
  attrs?: SawAttrs;
  children: readonly SawNode[];
}

const path = (attrs: SawAttrs): SawNode => ({ tag: 'path', attrs });
const rivet = (cx: number, cy: number): SawNode => ({ tag: 'circle', attrs: { cx, cy, r: 9, fill: LIGHT, stroke: EDGE, strokeWidth: 3 } });

/** In painting order: later parts lie on top of earlier ones. */
export const SAW_PARTS: readonly SawPart[] = [
  {
    name: 's',
    children: [
      path({ d: 'M380 57.5L414 137.5H370V57.5Z', fill: NAVY }),
      path({ d: 'M190 391H182V311H159Z', fill: NAVY }),
      path({ d: 'M380 97.5H211a62.7 62.7 0 0 0 0 125.4h140a64 64 0 0 1 0 128H176', fill: 'none', stroke: NAVY, strokeWidth: 80 }),
      rivet(228, 80),
      rivet(350, 364),
    ],
  },
  {
    name: 'arm-top',
    children: [
      path({ d: 'M372 58L458 58Q492 62 491 100L488 130L440 201L430 190Z', fill: LIGHT, stroke: EDGE, strokeWidth: 4, strokeLinejoin: 'round' }),
      path({ d: 'M380 74L436 192', fill: 'none', stroke: NAVY, strokeWidth: 9, strokeDasharray: '9 7' }),
      { tag: 'circle', attrs: { cx: 399, cy: 72, r: 7, fill: NAVY } },
    ],
  },
  {
    name: 'arm-bottom',
    children: [
      path({ d: 'M136 247L188 384L108 385Q80 380 77 342Q76 326 84 314L128 251Z', fill: LOWER, stroke: EDGE, strokeWidth: 4, strokeLinejoin: 'round' }),
      path({ d: 'M136 256L185 380', fill: 'none', stroke: NAVY, strokeWidth: 9, strokeDasharray: '9 7' }),
      { tag: 'circle', attrs: { cx: 176, cy: 374, r: 7, fill: NAVY } },
    ],
  },
  {
    name: 'a',
    children: [path({ d: 'M574 51L682 51L741 212L704 214L684 206L656 206L629 130L603 206L572 212L517 212Z', fill: LIGHT, stroke: EDGE, strokeWidth: 4, strokeLinejoin: 'round' })],
  },
  {
    name: 'hand-left',
    children: [
      path({
        d: 'M517 206Q545 214 566 212Q590 200 622 202L652 222L690 258Q702 284 690 303Q682 313 670 307Q664 320 650 315Q642 327 628 321Q616 329 604 320Q592 323 584 313Q573 313 568 304L562 303L526 395L437 395Z',
        fill: NAVY,
      }),
    ],
  },
  {
    name: 'hand-right',
    children: [
      path({ d: 'M741 206Q716 214 692 212Q670 200 640 204L612 224Q604 240 618 246Q634 246 644 236L690 276Q700 290 690 302L729 395L817 395Z', fill: NAVY }),
      {
        tag: 'g',
        attrs: { fill: 'none', stroke: LINE, strokeWidth: 3.4, strokeLinecap: 'round' },
        children: [
          'M523 287H552',
          'M702 287H731',
          'M612 224Q604 240 618 246Q634 246 644 236L688 274',
          'M568 276L586 304',
          'M588 272L610 308',
          'M610 270L634 306',
          'M634 264L664 300',
        ].map((d) => path({ d })),
      },
    ],
  },
  {
    name: 'w',
    children: [
      path({
        fillRule: 'evenodd',
        fill: NAVY,
        d: 'M734 56L858 56L905 166L948 54L1044 54L1091 166L1136 57L1263 57L1153 397L1049 397L1001 290L962 397L873 397ZM966 77L1030 77L1082 222L1068 267L1000 106L934 264L919 222ZM1002 133L1091 368L1070 368L1002 208L940 368L917 368Z',
      }),
      path({
        fill: LIGHT,
        d: 'M768 79L799 83L807 98L782 96ZM783.6 115.6L814.6 119.6L822.6 134.6L797.6 132.6ZM799.2 152.2L830.2 156.2L838.2 171.2L813.2 169.2ZM814.8 188.8L845.8 192.8L853.8 207.8L828.8 205.8ZM830.4 225.4L861.4 229.4L869.4 244.4L844.4 242.4ZM846 262L877 266L885 281L860 279ZM861.6 298.6L892.6 302.6L900.6 317.6L875.6 315.6ZM877.2 335.2L908.2 339.2L916.2 354.2L891.2 352.2ZM839 73L846 83L825 112L820 99ZM853.4 110.4L860.4 120.4L839.4 149.4L834.4 136.4ZM867.8 147.8L874.8 157.8L853.8 186.8L848.8 173.8ZM882.2 185.2L889.2 195.2L868.2 224.2L863.2 211.2ZM896.6 222.6L903.6 232.6L882.6 261.6L877.6 248.6ZM911 260L918 270L897 299L892 286ZM925.4 297.4L932.4 307.4L911.4 336.4L906.4 323.4ZM1216.5 96L1191.5 98L1199.5 83L1230.5 79ZM1200.9 132.6L1175.9 134.6L1183.9 119.6L1214.9 115.6ZM1185.3 169.2L1160.3 171.2L1168.3 156.2L1199.3 152.2ZM1169.7 205.8L1144.7 207.8L1152.7 192.8L1183.7 188.8ZM1154.1 242.4L1129.1 244.4L1137.1 229.4L1168.1 225.4ZM1138.5 279L1113.5 281L1121.5 266L1152.5 262ZM1122.9 315.6L1097.9 317.6L1105.9 302.6L1136.9 298.6ZM1107.3 352.2L1082.3 354.2L1090.3 339.2L1121.3 335.2ZM1178.5 99L1173.5 112L1152.5 83L1159.5 73ZM1164.1 136.4L1159.1 149.4L1138.1 120.4L1145.1 110.4ZM1149.7 173.8L1144.7 186.8L1123.7 157.8L1130.7 147.8ZM1135.3 211.2L1130.3 224.2L1109.3 195.2L1116.3 185.2ZM1120.9 248.6L1115.9 261.6L1094.9 232.6L1101.9 222.6ZM1106.5 286L1101.5 299L1080.5 270L1087.5 260ZM1092.1 323.4L1087.1 336.4L1066.1 307.4L1073.1 297.4Z',
      }),
    ],
  },
  // MOTORS, one part per letter.
  { name: 'l', attrs: { fill: INK }, children: [path({ d: 'M116 565L116 430L152 430L198.5 509L245 430L281 430L281 565L241 565L241 512L213 560L184 560L156 512L156 565Z' })] },
  { name: 'l', attrs: { fill: INK }, children: [{ tag: 'rect', attrs: { x: 342, y: 447, width: 118, height: 100, rx: 48, fill: 'none', stroke: INK, strokeWidth: 37 } }] },
  { name: 'l', attrs: { fill: INK }, children: [path({ d: 'M514 430L649 430L642 464L596 464L596 565L557 565L557 464L514 464Z' })] },
  { name: 'l', attrs: { fill: INK }, children: [{ tag: 'rect', attrs: { x: 703, y: 447, width: 118, height: 100, rx: 48, fill: 'none', stroke: INK, strokeWidth: 37 } }] },
  {
    name: 'l',
    attrs: { fill: INK },
    children: [path({ d: 'M884 447H972A29.5 29.5 0 0 1 972 506H902V565', fill: 'none', stroke: INK, strokeWidth: 35 }), path({ d: 'M944 512L984 512L1021 565L977 565Z' })],
  },
  { name: 'l', attrs: { fill: INK }, children: [path({ d: 'M1193 447H1102A25 25 0 0 0 1102 497H1156A25 25 0 0 1 1156 547.5H1060', fill: 'none', stroke: INK, strokeWidth: 35 })] },
];
