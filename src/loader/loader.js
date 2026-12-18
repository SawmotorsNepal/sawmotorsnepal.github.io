/*
 * Loading screen: counts from 0 to 100 while the page, the app and its 3D stage get ready, then
 * lifts. vite.loader.ts puts it in front of every page, inline, so it runs before anything else.
 *
 * The count follows real work. Each step has its share; between two steps it creeps on slowly,
 * so it never stands still and never runs ahead of what is done:
 *   dom      the page's HTML is read
 *   load     its pictures, typeface and scripts are in
 *   app      the app has started (App.tsx and PartsApp.tsx call sawLoader.done('app'))
 *   stage    the 3D machine is on stage (data-stage, set by canvas/Experience.tsx)
 *   painted  its painted surfaces are compiled (data-painted, set by canvas/Stage.tsx), so the
 *            first scroll never waits for a shader
 * Without WebGL the stage steps count as done. Whatever happens, after MAX the page shows and
 * goes on loading in view, as it did before there was a loading screen.
 */
(() => {
  const html = document.documentElement;
  const box = document.getElementById('saw-loader');
  if (!box) return;
  // Development tools that film or bake the stage (canvas/studio) need a clear screen.
  if (/^#(record|bake-studio)/.test(location.hash)) {
    box.remove();
    return;
  }

  const now = () => performance.now();
  const t0 = now();
  let seen = false;
  try {
    seen = sessionStorage.getItem('saw-loaded') === '1';
  } catch (e) {
    // storage blocked: every visit counts as the first
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Shortest run from 0 to 100: a full count on the first visit, a quick one on later pages. */
  const MIN = seen ? 800 : 1700;
  /**
   * Longest wait. A first visit on a small laptop (Intel HD 520) needs about 9.5 s, mostly to
   * compile the 3D shaders, and freezes the page for up to 0.9 s at a time while it does; the
   * browser keeps the compiled shaders, so later visits are ready in 3 to 5 s.
   */
  const MAX = 10000;

  // The list of spare parts is the one page without a 3D stage.
  const share = { dom: 10, load: 25, app: 15 };
  if (location.pathname !== '/parts/') Object.assign(share, { stage: 20, painted: 30 });
  let total = 0;
  for (const step in share) total += share[step];
  let left = Object.keys(share).length;
  let done = 0;
  const finish = (step) => {
    if (!share[step]) return;
    done += share[step] / total;
    share[step] = 0;
    if (--left === 0) done = 1;
  };
  window.sawLoader = { done: finish };
  html.dataset.loading = '';

  const once = { once: true };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => finish('dom'), once);
  else finish('dom');
  if (document.readyState === 'complete') finish('load');
  else addEventListener('load', () => finish('load'), once);
  const watch = () => {
    const stage = html.dataset.stage;
    const painted = 'painted' in html.dataset;
    if (stage === 'ready' || stage === 'unsupported' || painted) finish('stage');
    if (stage === 'unsupported' || painted) finish('painted');
  };
  const watcher = new MutationObserver(watch);
  watcher.observe(html, { attributes: true, attributeFilter: ['data-stage', 'data-painted'] });

  // The page under the curtain does not scroll and takes no focus.
  const keys = /^( |Spacebar|Tab|PageUp|PageDown|Home|End|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;
  const block = (e) => {
    if (e.type !== 'keydown' || keys.test(e.key)) e.preventDefault();
  };
  const grip = { capture: true, passive: false };
  const inputs = ['wheel', 'touchmove', 'keydown'];
  inputs.forEach((type) => addEventListener(type, block, grip));

  const num = box.querySelector('.ldr__num');
  const liquids = box.querySelectorAll('.ldr__liquid');
  const arc = box.querySelector('.ldr__arc');
  const tip = box.querySelector('.ldr__tip');
  const glow = box.querySelector('.ldr__glow');

  let shown = 0;
  let text = 0;
  let last = t0;

  const draw = (p) => {
    const n = Math.floor(p * 100 + 1e-6);
    if (n !== text) {
      text = n;
      num.textContent = n;
      box.setAttribute('aria-valuenow', n);
    }
    const level = `translate3d(0,${((1 - p) * 100).toFixed(3)}%,0)`;
    for (const liquid of liquids) liquid.style.transform = level;
    arc.style.strokeDashoffset = (100 - p * 100).toFixed(3);
    tip.style.transform = `rotate(${(p * 360).toFixed(2)}deg)`;
    glow.style.opacity = (0.2 + 0.8 * p).toFixed(3);
  };

  const leave = () => {
    try {
      sessionStorage.setItem('saw-loaded', '1');
    } catch (e) {
      // nothing to remember
    }
    window.sawLoader = { done() {} };
    setTimeout(
      () => {
        box.classList.add('is-leaving');
        delete html.dataset.loading;
        inputs.forEach((type) => removeEventListener(type, block, grip));
        watcher.disconnect();
        setTimeout(() => box.remove(), still ? 600 : 1400);
      },
      still ? 120 : 340,
    );
  };

  const frame = () => {
    try {
      const t = now();
      const dt = Math.min(t - last, 100);
      last = t;
      if (t - t0 > MAX) for (const step in share) finish(step);
      // Between two steps it creeps on at an even pace, so it moves until the last step is in.
      const goal = left ? done + (1 - done) * 0.9 * Math.min(1, (t - t0) / MAX) : 1;
      const target = Math.min(goal, (t - t0) / MIN, 1);
      const gap = target - shown;
      if (gap > 0) shown += Math.max(gap * (1 - Math.exp(-dt / 160)), Math.min(gap, dt / 1400));
      if (target === 1 && 1 - shown < 0.002) shown = 1;
      draw(shown);
      if (shown === 1) leave();
      else requestAnimationFrame(frame);
    } catch (e) {
      // The page matters more than its curtain.
      delete html.dataset.loading;
      inputs.forEach((type) => removeEventListener(type, block, grip));
      box.remove();
    }
  };
  requestAnimationFrame(frame);
})();
