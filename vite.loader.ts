import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { minifySync, type Plugin } from 'vite';
import { loaderMarkup, loaderRules } from './src/loader/markup.ts';

/**
 * Puts the loading screen (src/loader) into the HTML of every page, in the development server
 * and in the build, whose pages vite.prerender.ts writes from that HTML:
 *  - its style sheet first in the head, so the first paint is the loading screen;
 *  - its markup and script first in the body, ahead of the page, so the count starts at once.
 * Without JavaScript it never shows.
 */
export function loader(): Plugin {
  let root = process.cwd();
  let build = false;
  const read = (file: string) => readFileSync(join(root, 'src/loader', file), 'utf8');
  return {
    name: 'saw:loader',
    configResolved(config) {
      root = config.root;
      build = config.command === 'build';
    },
    transformIndexHtml(html) {
      // Read on every request, so that changes show in the development server.
      let css = read('loader.css');
      let js = read('loader.js');
      if (build) {
        css = css
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .replace(/\s*([{};,>])\s*/g, '$1')
          .replace(/:\s+/g, ':')
          .replace(/;}/g, '}')
          .trim();
        js = minifySync('loader.js', js).code.trim();
      }
      if (!html.includes('<body>')) throw new Error('saw:loader: <body> not found in index.html');
      return {
        html: html.replace('<body>', () => `<body>\n    ${loaderMarkup()}\n    <script>${js}</script>`),
        tags: [
          { tag: 'style', attrs: { id: 'saw-loader-style' }, children: css + loaderRules(), injectTo: 'head-prepend' },
          { tag: 'noscript', children: '<style>#saw-loader{display:none}</style>', injectTo: 'head-prepend' },
        ],
      };
    },
  };
}
