import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import react from '@vitejs/plugin-react';
import { build, type Plugin, type ResolvedConfig, type Rolldown } from 'vite';

/** Loaded right after the page, so fetch them alongside it instead of one after the other. */
const STAGE = 'src/components/canvas/Experience.tsx';
/** The spare parts pages: their app, needed to answer a tap, and their 3D machine. */
const PARTS = 'src/components/parts/PartsApp.tsx';
const EXPLORER = 'src/components/parts/ExplorerStage.tsx';
const RIG = {
  crane: 'src/components/canvas/machines/crane/CraneRig.tsx',
  truck: 'src/components/canvas/machines/truck/TruckRig.tsx',
  backhoe: 'src/components/canvas/machines/backhoe/BackhoeRig.tsx',
  compactor: 'src/components/canvas/machines/compactor/CompactorRig.tsx',
  tractor: 'src/components/canvas/machines/tractor/TractorRig.tsx',
};

/**
 * The web address of the finished site, e.g. `SITE_URL=https://example.com npm run build`.
 * Link previews (WhatsApp, Facebook) and the canonical address need it; without it the pages
 * work the same, only shared links show no picture.
 */
const SITE = process.env.SITE_URL?.replace(/\/$/, '');

/** The last element of the first screen. */
const expected = (page: { path: string; parts: boolean }) => {
  if (page.parts) return page.path === '/parts/' ? 'parts' : 'finder';
  return page.path === '/' ? 'story' : page.path.split('/').length > 3 ? 'chapter-2' : 'chapter-1';
};

const attribute = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Writes one finished page per address after the build, so that text is on screen before any
 * script runs:
 *  - the page itself, rendered to HTML (src/prerender.tsx) and later hydrated by main.tsx,
 *    with its own title, description and link preview;
 *  - the style sheet and the main typeface, inlined: one round trip less before the first
 *    paint, and no text in a fallback font;
 *  - preload hints for the 3D code of the page's machine, and on phones for its picture; on the
 *    spare parts pages for their own app first.
 * Beside them it writes 404.html (a mistyped address shows the front page), robots.txt and,
 * if the web address is known, sitemap.xml.
 */
export function prerender(): Plugin {
  let config: ResolvedConfig;
  let chunks: Rolldown.OutputChunk[] = [];
  return {
    name: 'saw:prerender',
    apply: 'build',
    // One style sheet for the whole app: it ends up inside the page, so no chunk may ask for it.
    config: () => ({ build: { cssCodeSplit: false } }),
    configResolved(resolved) {
      config = resolved;
    },
    writeBundle(_, bundle) {
      chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
    },
    async closeBundle() {
      const scratch = join(config.root, 'node_modules/.saw-prerender');
      await build({
        root: config.root,
        configFile: false,
        logLevel: 'error',
        plugins: [react()],
        ssr: { noExternal: true },
        build: { ssr: 'src/prerender.tsx', outDir: scratch, emptyOutDir: true, copyPublicDir: false, target: 'es2022' },
      });
      const { pages, business } = (await import(pathToFileURL(join(scratch, 'prerender.js')).href)) as typeof import('./src/prerender');
      const list = pages();
      await rm(scratch, { recursive: true, force: true });

      const out = resolve(config.root, config.build.outDir);
      const file = join(out, 'index.html');
      const html = await readFile(file, 'utf8');

      const sheet = html.match(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>\s*/);
      if (!sheet) throw new Error('prerender: style sheet not found in index.html');
      let css = await readFile(join(out, sheet[1]), 'utf8');
      await rm(join(out, sheet[1]));
      // The main typeface too. Registered from memory it is ready before the first layout; a
      // data: URL inside @font-face would arrive one layout later, after a fallback font.
      const rule = css.match(/@font-face\{[^}]*url\(\/(assets\/archivo-core[^)]+)\)[^}]*\}/);
      if (!rule) throw new Error('prerender: main typeface not found in the style sheet');
      const of = (name: string) => rule[0].match(new RegExp(`${name}:([^;}]+)`))![1];
      const data = await readFile(join(out, rule[1]), 'base64');
      const descriptors = JSON.stringify({ weight: of('font-weight'), stretch: of('font-stretch'), unicodeRange: of('unicode-range') });
      const font = `<script>document.fonts.add(new FontFace('Archivo',Uint8Array.from(atob('${data}'),(c)=>c.charCodeAt(0)),${descriptors}))</script>`;
      css = css.replace(rule[0], '');
      await rm(join(out, rule[1]));

      /** Chunks behind some source files, with everything they import. */
      const chunksOf = (sources: readonly string[]) => {
        const wanted = new Set<string>();
        const add = (chunk: Rolldown.OutputChunk | undefined) => {
          if (!chunk || chunk.isEntry || wanted.has(chunk.fileName)) return;
          wanted.add(chunk.fileName);
          for (const name of chunk.imports) add(chunks.find((c) => c.fileName === name));
        };
        for (const source of sources) add(chunks.find((c) => c.facadeModuleId?.replaceAll('\\', '/').endsWith(source)));
        return [...wanted];
      };

      for (const page of list) {
        // React puts its own preload hints (the logos) in front of the markup; they belong in the head.
        const [, own = '', body] = page.html.match(/^((?:<link[^>]*>)*)([\s\S]*)$/)!;
        // Low priority: the text, its typeface and the app itself come first. The front page
        // too: the loading screen (src/loader) waits for its 3D stage.
        const app = page.parts ? chunksOf([PARTS]) : [];
        const machine = page.path === '/parts/' ? [] : chunksOf(page.parts ? [EXPLORER, STAGE, RIG[page.machine]] : [STAGE, RIG[page.machine]]);
        const hints = machine
          .filter((name) => !app.includes(name))
          .map((name) => `<link rel="modulepreload" crossorigin fetchpriority="low" href="/${name}">`)
          .concat(app.map((name) => `<link rel="modulepreload" crossorigin href="/${name}">`))
          .concat(page.stage ? [`<link rel="preload" as="image" fetchpriority="high" href="${page.stage.href}" media="${page.stage.media}">`] : [])
          .reverse()
          .join('\n    ');
        const title = attribute(page.title);
        const description = attribute(page.description);
        const head = [
          `<meta name="description" content="${description}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="SAW Motors" />`,
          `<meta property="og:title" content="${title}" />`,
          `<meta property="og:description" content="${description}" />`,
          `<meta property="og:image" content="${SITE ?? ''}${page.picture}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          // No picture of a half-read first screen: what comes after it has to be there first.
          `<link rel="expect" href="#${expected(page)}" blocking="render" />`,
          ...(SITE ? [`<link rel="canonical" href="${SITE}${page.path}" />`, `<meta property="og:url" content="${SITE}${page.path}" />`] : []),
          ...(SITE && page.path === '/' ? [`<script type="application/ld+json">${JSON.stringify(business(SITE)).replace(/</g, '\\u003c')}</script>`] : []),
        ].join('\n    ');
        const finished = html
          .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
          .replace(/<meta name="description"[^>]*>/, () => head)
          .replace(sheet[0], () => `<style>${css.trim()}</style>\n    ${font}\n    ${own}${hints}\n  `)
          .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
        const folder = join(out, page.path);
        await mkdir(folder, { recursive: true });
        await writeFile(join(folder, 'index.html'), finished);
        // Unknown addresses open the front page (routes.ts), under its own address.
        if (page.path === '/') {
          await writeFile(
            join(out, '404.html'),
            finished
              .replace('<head>', () => `<head>\n    <meta name="robots" content="noindex" />\n    <script>history.replaceState(null, '', '/')</script>`)
              .replace(/\s*<link rel="canonical"[^>]*>/, ''),
          );
        }
      }
      await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n${SITE ? `\nSitemap: ${SITE}/sitemap.xml\n` : ''}`);
      if (SITE) {
        const urls = list.map((page) => `  <url><loc>${SITE}${page.path}</loc></url>`).join('\n');
        await writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      }
      config.logger.info(`prerendered ${list.length} pages${SITE ? ` for ${SITE}` : ' (set SITE_URL for link previews)'}`);
    },
  };
}
