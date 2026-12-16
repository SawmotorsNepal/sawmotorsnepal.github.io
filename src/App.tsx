import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { HomePage } from './components/home/HomePage';
import { ScrollController } from './components/scroll/ScrollController';
import { TopBar } from './components/ui/TopBar';
import { ChapterRail } from './components/ui/ChapterRail';
import { IntroHero } from './components/ui/IntroHero';
import { ChapterOverlay } from './components/ui/ChapterOverlay';
import { EngineMarkers } from './components/ui/EngineMarkers';
import { TelemetryHUD } from './components/ui/TelemetryHUD';
import { ChapterSections } from './components/ui/ChapterSections';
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
// waiting for it; machine pages request it right away.
const load = () => import('./components/canvas/Experience');
const experience = import.meta.env.SSR ? new Promise<never>(() => undefined) : useExperienceStore.getState().page === 'home' ? firstScreen().then(load) : load();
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
class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    document.documentElement.dataset.stage = 'unsupported';
    console.error('3D stage unavailable:', error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function App() {
  // The page arrives as finished HTML (see vite.prerender.ts); the stage joins it afterwards.
  const [live, setLive] = useState(false);
  const page = useExperienceStore((s) => s.page);
  useEffect(() => {
    setLive(true);
    delete document.documentElement.dataset.start;
    replayEarlyClick();
    return listenToHistory();
  }, []);

  return (
    <>
      {/* Fixed WebGL stage (pointer-events: none). It stays when the page around it changes. */}
      <div className="canvas-shell" aria-hidden="true">
        {live && (
          <StageBoundary>
            <Suspense fallback={null}>
              <Experience />
            </Suspense>
          </StageBoundary>
        )}
      </div>
      <div className="vignette" aria-hidden="true" />
      <p className="stage-status" role="status">
        <span className="stage-status__loading">Preparing 3D machine</span>
        <span className="stage-status__unsupported">3D view needs WebGL 2. All specifications are available below.</span>
      </p>
      {page === 'home' ? <HomePage /> : <MachinePage />}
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
      {/* Each boundary hydrates on its own, in small steps. */}
      <Suspense>
        <ChapterOverlay />
      </Suspense>
      <TelemetryHUD />

      {/* Scrolling document: intro → 6 chapters */}
      <main className="scroller">
        <IntroHero />
        <Suspense>
          <ChapterSections />
        </Suspense>
      </main>

      <ScrollController />
    </>
  );
}
