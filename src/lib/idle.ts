/** Run small jobs one after the other, each when the browser has nothing better to do. */
export function whenIdle(jobs: readonly (() => void)[], timeout = 5000): () => void {
  const ric = typeof requestIdleCallback === 'function';
  let next = 0;
  let id = 0;
  const queue = () => {
    if (next >= jobs.length) return;
    const run = () => {
      jobs[next++]();
      queue();
    };
    id = ric ? requestIdleCallback(run, { timeout }) : window.setTimeout(run, 120);
  };
  queue();
  return () => (ric ? cancelIdleCallback(id) : clearTimeout(id));
}

/**
 * Text that is not on screen yet skips layout until it is marked as laid out (see the
 * `data-laid` rules in global.css and sheet.css). Setting 36 cuts of the typeface at once
 * would otherwise hold up the first paint by a third of a second on a small laptop.
 */
export const layOut = (el: HTMLElement | null): void => {
  if (el && el.dataset.laid === undefined) el.dataset.laid = '';
};
