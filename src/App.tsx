import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { HomePage } from './components/home/HomePage';
import { ScrollController } from './components/scroll/ScrollController';
import { TopBar } from './components/ui/TopBar';
import { ChapterRail } from './components/ui/ChapterRail';
import { IntroHero } from './components/ui/IntroHero';
import { ChapterPanels } from './components/ui/ChapterPanels';
import { EngineMarkers } from './components/ui/EngineMarkers';
import { StagePicture } from './components/ui/StagePicture';
import { TelemetryHUD } from './components/ui/TelemetryHUD';
import { ChapterSix } from './components/ui/ChapterSix';
import { SearchDialog } from './components/ui/Search';
import { LeafletViewer } from './components/ui/Leaflet';
import { whenIdle } from './lib/idle';
import { listenToHistory } from './lib/navigate';
import { useExperienceStore } from './store/useExperienceStore';

/**
 * The front page opens with pictures, so the 3D code stays out of their way: it starts when
 * the first screen is complete, or at the first scroll, touch, key or change of page.
 */
const firstScreen = () =>
  new Promise<void>((resolve) => {
    const signals = ['scroll', 'wheel', 'pointerdown', 'touchstart', 'keydown'] as const;
    const go = () => {
      signals.forEach((name) => removeEventListener(name, go));
      leave();
      resolve();
    };
    const leave = useExperienceStore.subscribe((s) => s.page !== 'home' && go());
    signals.forEach((name) => addEventListener(name, go, { passive: true }));
    const rest = () => void whenIdle([go], 1500);
    if (document.readyState === 'complete') rest();
    else addEventListener('load', rest, { once: true });
  });

// three.js is most of the bundle. The page itself paints and becomes interactive without
// waiting for it; machine pages request it right away, and so does the front page while the
// loading screen (src/loader) covers it, because the screen waits for the 3D stage.
const load = () => import('./components/canvas/Experience');
const covered = () => 'loading' in document.documentElement.dataset;
const experience = import.meta.env.SSR ? new Promise<never>(() => undefined) : useExperienceStore.getState().page === 'home' && !covered() ? firstScreen().then(load) : load();
experience.catch(() => undefined); // surfaced through <StageBoundary>
const Experience = lazy(() => experience);

/** A button or link pressed before the app had started was noted by the script in index.html. */
function replayEarlyClick() {
  const early = window.earlyClick;
  if (!early) return;
  document.removeEventListener('click', early, true);
  window.earlyClick = undefined;
  early.button?.click();
}

/** The specs, charts and comparison stay usable if WebGL is missing or fails. */
class StageBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    document.documentElement.dataset.stage = 'unsupported';
    console.error('3D stage unavailable:', error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function App() {
  // The page arrives as finished HTML (see vite.prerender.ts); the stage joins it afterwards.
  const [live, setLive] = useState(false);
  const [flat, setFlat] = useState(false);
  const page = useExperienceStore((s) => s.page);
  useEffect(() => {
    setLive(true);
    delete document.documentElement.dataset.start;
    replayEarlyClick();
    window.sawLoader?.done('app');
    return listenToHistory();
  }, []);

  return (
    <>
      {/* Fixed WebGL stage (pointer-events: none). It stays when the page around it changes. */}
      <div className={`canvas-shell canvas-shell--${page}`} aria-hidden="true">
        {page === 'machine' && <StagePicture always={flat} />}
        {live && (
          <StageBoundary onFail={() => setFlat(true)}>
            <Suspense fallback={null}>
              <Experience />
            </Suspense>
          </StageBoundary>
        )}
      </div>
      <div className="vignette" aria-hidden="true" />
      <p className="stage-status" role="status">
        <span className="stage-status__loading">Preparing 3D machine</span>
        <span className="stage-status__unsupported">3D view not available on this device</span>
      </p>
      {page === 'home' ? <HomePage /> : <MachinePage />}
      <SearchDialog />
    </>
  );
}

/** Landing screen of a brand and the six chapters of its machines. */
function MachinePage() {
  return (
    <>
      <EngineMarkers />
      {/* Fixed chrome */}
      <TopBar />
      <ChapterRail />
      <TelemetryHUD />

      {/* Scrolling document: intro → 6 chapters. Each boundary hydrates on its own, in small steps. */}
      <main className="scroller scroller--machine">
        <IntroHero />
        <Suspense>
          <ChapterPanels />
        </Suspense>
        <Suspense>
          <ChapterSix />
        </Suspense>
      </main>

      <ScrollController />
      <LeafletViewer />
    </>
  );
}
