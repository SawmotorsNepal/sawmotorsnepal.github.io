import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Mesh, PlaneGeometry, WebGLRenderTarget, type Material, type Object3D } from 'three';
import { whenIdle } from '../../lib/idle';
import { play, stage, wake } from '../../lib/stage';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { activeRig } from './batch/RigBatch';
import { keyDepthMaterial, type BakedRig } from './batch/bakeRig';
import { ContactShadowPass } from './effects/ContactShadowPass';
import { envelopeMaterial } from './effects/WorkingEnvelope';
import { soilMaterial } from './effects/SoilStrip';
import { anyDecal, decalArtwork } from './parts/CanvasDecals';
import { otherMaterials, paintedMaterials } from './parts/MachineMaterials';
import { ResolutionGovernor } from './ResolutionGovernor';
import { studio } from './StudioEnvironment';

/** Chapters 2–3 show flowing oil and a pulsing envelope, and the front page's machines work on, even when nobody scrolls. */
const alwaysMoving = () => (transient.cf > 0.9 && transient.cf < 3.02) || play.joints !== null;
/** So long after the last scroll the page counts as at rest. */
const QUIET_MS = 600;
/** Pause between two pictures of a front page machine that works while nobody scrolls: 30 a second. */
const CALM_MS = 30;

/**
 * Owns drawing. Taking over from R3F's automatic render (positive priority) lets it
 *  1. bring the machine on screen early, in three steps: the hologram first, its painted
 *     surfaces behind it, everything that later chapters need in idle time;
 *  2. redraw shadows only when a joint has moved;
 *  3. stop drawing when nothing changes or the stage is covered by Chapter 6.
 */
export function Stage({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const setDpr = useThree((s) => s.setDpr);
  const contact = useMemo(() => new ContactShadowPass(0.55), []);
  const governor = useMemo(() => new ResolutionGovernor(), []);
  const calmGovernor = useMemo(() => new ResolutionGovernor(2), []);
  const state = useRef({ phase: 'waiting' as 'waiting' | 'compiling' | 'ready', rig: null as BakedRig | null, engineFor: null as BakedRig | null, next: null as (() => void) | null, drawnPainted: false, drawnAt: 0, place: 0, placeAt: 0 });
  const alive = useRef(true);

  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.setClearAlpha(0);
    stage.invalidate = () => invalidate();
    stage.painted = false;
    return () => {
      stage.invalidate = null;
      stage.painted = false;
      delete document.documentElement.dataset.painted;
    };
  }, [gl, invalidate]);

  useEffect(() => {
    alive.current = true;
    // Any product, chapter, toggle or boom-variant change needs a redraw.
    const unsubscribe = useExperienceStore.subscribe(wake);
    wake();
    return () => {
      alive.current = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => () => contact.dispose(), [contact]);

  /** Step 1: the hologram, the floor and the shadows, all with small shaders. */
  const compile = async (rig: BakedRig) => {
    state.current.phase = 'compiling';
    rig.sync(); // hides what is not on stage yet
    const shown: Object3D[] = [];
    scene.traverseVisible((node) => {
      const material = (node as Mesh).material as Material | undefined;
      if (material?.visible) shown.push(node);
    });
    const speck = new PlaneGeometry(0.01, 0.01);
    // The shadow pass runs off-screen and without fog, which is another variant.
    const offscreen = new WebGLRenderTarget(4, 4);
    const fog = scene.fog;
    gl.setRenderTarget(offscreen);
    scene.fog = null;
    const shadow = gl.compileAsync(new Mesh(speck, keyDepthMaterial), camera, scene);
    scene.fog = fog;
    gl.setRenderTarget(null);
    await Promise.all([...shown.map((node) => gl.compileAsync(node, camera, scene)), contact.compileAsync(gl, speck), shadow]);
    offscreen.dispose();
    if (!alive.current) return;
    state.current.phase = 'ready';
    onReady();
    wake();
    // After the first frame: until it is out, the graphics driver has nothing else to do.
    state.current.next = () => setTimeout(() => void paint(speck), 60);
  };

  /**
   * Step 2, behind the hologram: materials with lights, shadows and reflections, which take
   * seconds to compile on a small laptop. Step 3 prepares the engine bay, the reach envelope
   * and the soil, so neither scrolling nor a machine switch ever waits for a shader.
   */
  const paint = async (speck: PlaneGeometry) => {
    // The stand-in has position, normal and uv, because they are part of the shader variant.
    const prepare = (material: Material) => gl.compileAsync(new Mesh(speck, material), camera, scene);
    const decal = anyDecal();
    await Promise.all([studio.ready, ...paintedMaterials().map(prepare), decal && prepare(decal)]);
    if (!alive.current) return;
    stage.painted = true;
    activeRig.current?.draft(false);
    wake();
    invalidate(); // also behind a covering page: the first painted frame takes longest
    sendArtwork();
    whenIdle([...otherMaterials(), envelopeMaterial(), soilMaterial()].map((material) => () => void (alive.current && prepare(material))));
  };

  /**
   * Logos and stripes appear with the paint, while the visitor scrolls. Sending all of them to
   * the GPU at that moment stops the page for almost half a second on a small laptop, so each
   * one goes ahead in idle time. Those that are there already cost nothing.
   */
  const sendArtwork = () => whenIdle(decalArtwork().map((map) => () => void (alive.current && gl.initTexture(map))));

  useFrame((root) => {
    const s = state.current;
    const rig = activeRig.current;
    if (s.phase === 'waiting' && rig) void compile(rig);
    // Behind the front page's first screen it still draws, up to the first painted frame.
    if (s.phase !== 'ready' || !rig || (stage.covered && s.drawnPainted)) return;

    const now = performance.now();
    const place = transient.cf + play.at;
    if (place !== s.place) {
      s.place = place;
      s.placeAt = now;
    }
    const awake = now < stage.awakeUntil;
    const moving = awake || stage.ambient > 0 || (alwaysMoving() && !useExperienceStore.getState().reducedMotion);
    // The front page's machines work on at rest. Half the pictures are enough then, and each can be sharper.
    const calm = moving && !awake && play.joints !== null && !stage.fixedRatio;
    if (calm && now - s.drawnAt < CALM_MS) {
      invalidate();
      return;
    }
    s.drawnAt = now;
    // Last frame before the stage sleeps: draw it super-sampled, it stays on screen.
    const cssPixels = root.size.width * root.size.height;
    const sceneKey = `${transient.chapter}:${useExperienceStore.getState().scene}`;
    const pace = calm ? calmGovernor : governor;
    for (const g of [governor, calmGovernor]) {
      g.enter(sceneKey);
      if (moving && g === pace) g.tick(now, now - s.placeAt > QUIET_MS);
      else g.rest();
    }
    const ratio = stage.fixedRatio || (moving ? pace.moving(cssPixels) : governor.still(cssPixels));
    if (Math.abs(root.viewport.dpr - ratio) > 1e-3) setDpr(ratio);

    if (rig.sync() || rig !== s.rig) {
      if (rig !== s.rig && stage.painted) sendArtwork();
      s.rig = rig;
      contact.render(gl, rig);
      gl.shadowMap.needsUpdate = true;
    }
    // The front page never opens an engine bay, so it does not spend time on building one.
    if (stage.painted && rig !== s.engineFor && useExperienceStore.getState().page === 'machine') {
      s.engineFor = rig;
      const { engineBuilt, buildEngine } = useExperienceStore.getState();
      if (!engineBuilt) whenIdle([buildEngine], 4000);
    }
    gl.render(scene, camera);
    if (stage.painted && !s.drawnPainted) document.documentElement.dataset.painted = ''; // the picture that stood in can go
    s.drawnPainted = stage.painted;
    s.next?.();
    s.next = null;

    if (moving) invalidate();
  }, 1);

  return <primitive object={contact.object} />;
}
