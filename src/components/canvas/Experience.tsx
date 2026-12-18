import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import { setConsoleFunction, WebGLRenderer, type WebGLRendererParameters } from 'three';
import { Director } from './Director';
import { Backdrop } from './Backdrop';
import { CameraRig } from './CameraRig';
import { Ground, BG_COLOR } from './Ground';
import { Stage } from './Stage';
import { StudioEnvironment } from './StudioEnvironment';
import { MarkerProjector } from './engine/MarkerProjector';
import { MachineSwitch } from './machines/MachineSwitch';

/** Development tool, see studio/StudioBaker.tsx. Not part of the production build. */
const StudioBaker = import.meta.env.DEV && location.hash === '#bake-studio' ? lazy(() => import('./studio/StudioBaker')) : null;
/** Development tool, see studio/ClipRecorder.tsx. */
const ClipRecorder = import.meta.env.DEV && location.hash.startsWith('#record') ? lazy(() => import('./studio/ClipRecorder')) : null;

// React Three Fiber 9 still builds a THREE.Clock, which three.js calls deprecated. Nothing here
// can change that, so this one message stays out of the visitors' consoles.
setConsoleFunction((type, message, ...rest) => {
  if (!message.startsWith('THREE.Clock:')) console[type](message, ...rest);
});

const setStageState = (value: 'ready' | 'loading') => {
  document.documentElement.dataset.stage = value;
};

const onReady = () => setStageState('ready');

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits until someone looks at the page: in the background a phone can refuse it the GPU. */
const inView = async () => {
  if (document.hidden) await new Promise((r) => document.addEventListener('visibilitychange', r, { once: true }));
};

/** `extra`: more for the scene, such as the controls of the spare parts pages. */
export default function Experience({ extra }: { extra?: ReactNode } = {}) {
  // <Canvas> creates its renderer asynchronously, out of reach of an error boundary, so a
  // failure is carried into the next render.
  const [failure, setFailure] = useState<Error | null>(null);
  if (failure) throw failure;
  // Bumped to rebuild the stage after the GPU drops the context (driver reset, sleep, another
  // app in front of the browser for a while).
  const [generation, setGeneration] = useState(0);
  const live = useRef(0);

  useEffect(() => {
    live.current = generation;
    return () => {
      live.current = -1;
    };
  }, [generation]);

  const onCreated = useCallback(
    (s: RootState) => {
      s.gl.toneMappingExposure = 1.06;
      // Reading shader logs forces a synchronous wait, so only do it in development.
      s.gl.debug.checkShaderErrors = import.meta.env.DEV;
      s.gl.domElement.addEventListener('webglcontextlost', () => {
        if (live.current !== generation) return; // normal teardown of an old stage
        setStageState('loading');
        void pause(600)
          .then(inView)
          .then(() => setGeneration(generation + 1));
      });
      // Dev-only handle for profiling (renderer.info, scene graph) in the console.
      if (import.meta.env.DEV) (window as unknown as { __r3f: unknown }).__r3f = s;
    },
    [generation],
  );

  const createRenderer = useCallback(
    async (defaults: { canvas: unknown }) => {
      for (let attempt = 1; ; attempt++) {
        try {
          const renderer = new WebGLRenderer({
            canvas: defaults.canvas as WebGLRendererParameters['canvas'],
            antialias: true,
            alpha: !!ClipRecorder, // the recorder cuts machines out of their background
            stencil: false,
            powerPreference: 'high-performance',
          });
          // Asked (and cached) now: during the first frame the answer would have to wait for the GPU.
          renderer.capabilities.getMaxAnisotropy();
          return renderer;
        } catch (error) {
          // A stage that has run before only has to wait for the GPU.
          if ((generation > 0 || document.hidden) && attempt < 5) {
            await pause(1500);
            await inView();
            continue;
          }
          setFailure(new Error('WebGL 2 is not available', { cause: error }));
          return new Promise<WebGLRenderer>(() => undefined); // the stage is about to be removed
        }
      }
    },
    [generation],
  );

  return (
    <Canvas
      key={generation}
      frameloop="demand"
      shadows="percentage"
      dpr={1}
      gl={createRenderer}
      camera={{ fov: 36, near: 0.1, far: 220, position: [9, 1, 9] }}
      onCreated={onCreated}
    >
      <color attach="background" args={[BG_COLOR]} />
      <fog attach="fog" args={[BG_COLOR, 30, 90]} />

      <Backdrop />
      <Director />
      <CameraRig />
      <Stage onReady={onReady} />

      <hemisphereLight args={['#dfeeff', '#2c2924', 0.3]} />
      {/* Key light: the only shadow caster (tight ortho frustum around the work area).
          Never toggled at runtime — changing the light set recompiles every shader. */}
      <directionalLight
        position={[9, 17, 11]}
        intensity={2.5}
        color="#fff3e2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-left={-14}
        shadow-camera-right={18}
        shadow-camera-top={16}
        shadow-camera-bottom={-12}
        shadow-camera-near={2}
        shadow-camera-far={60}
      />
      {/* Fills: cool rim from the far side (Chapter 3 backhoe is shot from −Z) + soft front fill. */}
      <directionalLight position={[-10, 8, -10]} intensity={1.7} color="#cfe0ff" />
      <directionalLight position={[3, 5, -13]} intensity={0.7} color="#ffffff" />
      <directionalLight position={[-6, 4, 12]} intensity={0.35} color="#ffffff" />

      <StudioEnvironment />
      {StudioBaker && (
        <Suspense fallback={null}>
          <StudioBaker />
        </Suspense>
      )}
      {ClipRecorder && (
        <Suspense fallback={null}>
          <ClipRecorder />
        </Suspense>
      )}
      <MachineSwitch />
      {extra}
      <MarkerProjector />
      <Ground />
      {/* Shadow catcher for the key light (the floor itself is a custom shader). */}
      <mesh name="shadow" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <shadowMaterial transparent opacity={0.42} color="#000000" />
      </mesh>
    </Canvas>
  );
}
