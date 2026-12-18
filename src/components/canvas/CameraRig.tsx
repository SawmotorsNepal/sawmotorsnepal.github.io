import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Fog, type PerspectiveCamera } from 'three';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { layout } from '../../lib/layout';
import { frameDelta, stage } from '../../lib/stage';
import { framing, free, measureFreeArea, measureIntroAreas, type Area } from '../../lib/freeArea';
import { clamp, DEG, dampFactor, lerp, sampleScalar, sampleVec3, smoothstep } from '../../lib/tracks';
import { backdrop } from './Backdrop';
import { buildCameraShots, gearOf, type Gear, type Subject } from './cameraShots';

const tmpP: [number, number, number] = [0, 0, 0];
const tmpT: [number, number, number] = [0, 0, 0];
const pos = new Vector3();
const tgt = new Vector3();
const forward = new Vector3();
const right = new Vector3();
const up = new Vector3();
const rel = new Vector3();

interface Fit {
  /** Factor on the distance between camera and target. */
  scale: number;
  /** Where the image centre has to move, in pixels. */
  x: number;
  y: number;
  /** Width ÷ height of the subject. */
  shape: number;
}

/**
 * Distance and image offset that make `points` fill `area`, for a camera that looks at `tgt`
 * from the direction of `pos`. Projected size falls with distance, so a few steps settle it.
 */
function fitSubject(points: readonly (readonly [number, number, number])[], area: Area, fovDeg: number, W: number, H: number, out: Fit): Fit {
  const focal = H / (2 * Math.tan((fovDeg * Math.PI) / 360));
  forward.subVectors(tgt, pos);
  const distance = forward.length();
  forward.multiplyScalar(1 / distance);
  right.crossVectors(forward, camUp).normalize();
  up.crossVectors(right, forward);
  let scale = 1;
  for (let step = 0; step < 6; step++) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of points) {
      rel.set(p[0] - tgt.x, p[1] - tgt.y, p[2] - tgt.z);
      const depth = Math.max(0.5, distance * scale + rel.dot(forward));
      const x = (rel.dot(right) / depth) * focal;
      const y = (rel.dot(up) / depth) * focal;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    out.x = (x0 + x1) / 2 - ((area.x0 + area.x1) / 2 - W / 2);
    out.y = -(y0 + y1) / 2 - ((area.y0 + area.y1) / 2 - H / 2);
    const need = Math.max((x1 - x0) / Math.max(area.x1 - area.x0, 60), (y1 - y0) / Math.max(area.y1 - area.y0, 60));
    out.scale = scale;
    out.shape = (x1 - x0) / (y1 - y0);
    if (Math.abs(need - 1) < 0.004) break;
    scale = clamp(scale * need, 0.45, 4);
  }
  return out;
}

const camUp = new Vector3(0, 1, 0);
const fitted: Fit = { scale: 1, x: 0, y: 0, shape: 1 };
const SIDES = ['x0', 'x1', 'y0', 'y1'] as const;
const GEAR = ['jib', 'tool', 'lattice', 'latticeDeg'] as const;

/**
 * Scroll-driven camera.
 *
 * - Damps the CHAPTER COORDINATE (not the position), then samples the shot
 *   tracks: the camera always travels along the choreographed path — including
 *   orbit waypoints — even when the user drags the scrollbar across chapters.
 * - Wide shots name their subject (see cameraShots.ts). Distance and a projection
 *   view-offset are solved so that it fills the area which panel, rail, readings and top bar
 *   leave free, whatever the screen shape.
 * - Close-ups use the tracks as they are, shifted clear of the panel; where the stage is
 *   narrow they dolly back by `portraitDolly`.
 * - In the reading layout (phones, portrait tablets) the stage is a window of its own: nothing
 *   lies beside the machine, and the landing screen already shows Chapter 1's opening shot.
 * - On the reset frame everything snaps (Chapter 1, zero carry-over).
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const product = useExperienceStore((s) => s.activeProduct);
  const variantId = useExperienceStore((s) => s.boomVariantId);
  const crane = useExperienceStore((s) => s.crane);
  const tractor = useExperienceStore((s) => s.tractor);
  const drive = useExperienceStore((s) => s.drive);
  const whole = useExperienceStore((s) => s.page === 'home');
  const reducedMotion = useExperienceStore((s) => s.reducedMotion);
  const aspectBucket = Math.round((size.width / Math.max(1, size.height)) * 10) / 10;
  const shots = useMemo(() => buildCameraShots(product, { variantId, crane, tractor, drive, whole }, aspectBucket), [product, variantId, crane, tractor, drive, whole, aspectBucket]);
  const st = useRef({ cf: 0, px: 0, py: 0, init: false, offX: Number.NaN, offY: Number.NaN, w: 0, h: 0, key: '', checked: 0 });
  const area = useRef<Area>({ x0: 0, x1: 1, y0: 0, y1: 1 });
  const areaTarget = useRef<Area>({ x0: 0, x1: 1, y0: 0, y1: 1 });
  const introArea = useRef<Area>({ x0: 0, x1: 1, y0: 0, y1: 1 });
  const introTarget = useRef<Area>({ x0: 0, x1: 1, y0: 0, y1: 1 });
  const gear = useRef<Gear>({ jib: 0, tool: 0, lattice: 0, latticeDeg: 0 });

  useFrame((state, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const s = st.current;
    const snap = transient.snapThisFrame || !s.init;
    s.init = true;

    if (stage.view) {
      const { turn, rise, fov, at, x, y, metre } = stage.view;
      const { width, height } = state.size;
      const distance = 1 / (2 * Math.tan((fov * DEG) / 2) * metre);
      tgt.set(...at);
      pos.set(Math.cos(turn * DEG) * Math.cos(rise * DEG), Math.sin(rise * DEG), Math.sin(turn * DEG) * Math.cos(rise * DEG)).multiplyScalar(distance).add(tgt);
      camera.position.copy(pos);
      camera.lookAt(tgt);
      camera.fov = fov;
      camera.setViewOffset(width, height, (0.5 - x) * width, (0.5 - y) * height, width, height);
      s.w = 0; // the choreographed camera sets its own offset again
      return;
    }

    const reading = layout.reading && !whole;
    const goal = stage.cameraCf ?? (reading ? Math.max(0, transient.cf) : transient.cf);
    s.cf = snap || reducedMotion ? goal : s.cf + (goal - s.cf) * dampFactor(3.2, dt);
    const cf = s.cf;

    sampleVec3(shots.pos, cf, tmpP);
    sampleVec3(shots.target, cf, tmpT);
    let fov = sampleScalar(shots.fov, cf);
    if (framing.beyond !== 1) fov = (2 * Math.atan(Math.tan((fov * DEG) / 2) * framing.beyond)) / DEG;
    tgt.set(tmpT[0], tmpT[1], tmpT[2]);
    pos.set(tmpP[0], tmpP[1], tmpP[2]);

    const W = state.size.width;
    const H = state.size.height;
    const aspect = W / Math.max(1, H);
    // Front page on a portrait screen: the words are a sheet at the lower edge, so the subject
    // is lifted instead of shifted.
    const sheetLayout = !reading && H >= W;
    if (aspect < 1.25) {
      const kd = Math.pow(clamp(1.25 / aspect, 1, 3), 0.82);
      pos.sub(tgt).multiplyScalar(1 + (kd - 1) * sampleScalar(shots.portraitDolly, cf)).add(tgt);
      fov += 4;
    }

    const hud = smoothstep(0.85, 1.05, cf); // Chapter 1 has no instrument strip
    const compact = !reading && !sheetLayout && (H <= 520 || W <= 1100);
    let fit = 1;
    if (compact) {
      // The strip takes the bottom edge and the panel nearly half the width.
      fit = H <= 520 ? 1.2 : 1.1;
    } else if (sheetLayout && W < 600) {
      // Short phones: step back until the machine fits between strip and sheet.
      const gap = 0.65 * H - 110 - 80 * hud;
      fit = lerp(1, clamp((0.9 * W) / gap, 1, 1.5), smoothstep(-0.3, 0, cf));
    }
    if (fit !== 1) pos.sub(tgt).multiplyScalar(fit).add(tgt);

    // Free area: measured when the layout can have changed, then eased.
    const chapter = clamp(Math.floor(cf) + 1, 1, 5);
    const fittedGear = gearOf(useExperienceStore.getState().attachments);
    const kg = snap ? 1 : dampFactor(5, dt);
    for (const part of GEAR) gear.current[part] += (fittedGear[part] - gear.current[part]) * kg;
    const pointsOf = (subject: Subject) => (typeof subject.points === 'function' ? subject.points(gear.current, cf) : subject.points);

    const key = `${W}x${H}:${chapter}:${cf < 0}:${product}:${reading}`;
    const now = performance.now();
    if (key !== s.key || now - s.checked > 700) {
      s.checked = now;
      const first = snap || !s.key;
      s.key = key;
      areaTarget.current = measureFreeArea(W, H, sheetLayout, chapter);
      if (first) area.current = { ...areaTarget.current };
      const opening = shots.subjects.find((subject) => subject.intro);
      if (cf < 0 && opening) {
        let closest = Infinity;
        for (const place of measureIntroAreas(W, H)) {
          fitSubject(pointsOf(opening), place, fov, W, H, fitted);
          if (fitted.scale >= closest) continue;
          closest = fitted.scale;
          introTarget.current = place;
        }
        if (first) introArea.current = { ...introTarget.current };
      }
    }
    const ka = snap ? 1 : dampFactor(6, dt);
    for (const side of SIDES) {
      area.current[side] += (areaTarget.current[side] - area.current[side]) * ka;
      introArea.current[side] += (introTarget.current[side] - introArea.current[side]) * ka;
      free[side] = area.current[side];
    }

    let held = 0;
    let scale = 1;
    let fitX = 0;
    let fitY = 0;
    for (const subject of shots.subjects) {
      const [a, b, c, d] = subject.window;
      if (cf <= a || cf >= d) continue;
      const weight = smoothstep(a, b, cf) * (1 - smoothstep(c, d, cf));
      if (weight <= 0) continue;
      const under = subject.underHud && !reading && !sheetLayout && !compact ? subject.underHud(cf) : 0;
      const place = subject.intro ? introArea.current : under > 0 ? { ...area.current, y1: lerp(area.current.y1, H - 18, under) } : area.current;
      fitSubject(pointsOf(subject), place, fov, W, H, fitted);
      const [from, to] = subject.room ?? [1, 1];
      const breath = lerp(from, to, clamp((cf - b) / Math.max(c - b, 1e-3), 0, 1));
      framing.shape = fitted.shape;
      held += weight;
      scale += weight * (fitted.scale * breath - 1);
      fitX += weight * fitted.x;
      fitY += weight * fitted.y;
    }
    if (held > 1) scale = 1 + (scale - 1) / held;
    if (held > 0) pos.sub(tgt).multiplyScalar(scale).add(tgt);

    // Pointer parallax (smoothed separately so it never lags the scroll path).
    const kp = snap ? 1 : dampFactor(2.5, dt);
    s.px += ((reducedMotion ? 0 : transient.pointer.x) - s.px) * kp;
    s.py += ((reducedMotion ? 0 : transient.pointer.y) - s.py) * kp;
    pos.x += s.px * 0.35;
    pos.y += s.py * 0.22;

    camera.position.copy(pos);
    camera.lookAt(tgt);

    // Fog belongs to the background. Portrait screens dolly far back, so keep its
    // start behind the machine or the machine itself turns black.
    const fog = state.scene.fog as Fog | null;
    if (fog) {
      fog.near = Math.max(30, pos.distanceTo(tgt) * 1.3);
      fog.far = fog.near + 60;
    }

    // Panel-aware framing: shift the projection centre while chapter panels show.
    const presence = 1 - smoothstep(4.95, 5.3, cf);
    let offX = 0;
    let offY = 0;
    if (reading) {
      // Centre of the window above the instrument strip
      offY = H / 2 - (area.current.y0 + area.current.y1) / 2;
    } else if (sheetLayout) {
      // Centre of the gap between the top bar and the sheet with the words
      const lift = 0.175 * H - 9 - 40 * hud;
      offY = lerp(0.02 * H, lift, smoothstep(-0.7, 0, cf)) * presence;
    } else {
      offX = -(W <= 1100 ? 0.18 : 0.12) * W * presence;
      if (compact) offY = 20 * hud * presence;
    }
    // Where two subjects overlap their weights add up to about one.
    const share = Math.min(held, 1);
    offX = offX * (1 - share) + (held > 0 ? (fitX / held) * share : 0);
    offY = offY * (1 - share) + (held > 0 ? (fitY / held) * share : 0);
    backdrop.x = 0.5 - offX / W;
    backdrop.y = 0.5 + offY / H;
    let dirty = Math.abs(camera.fov - fov) > 0.01;
    camera.fov = fov;
    if (Math.abs(offX - s.offX) > 0.5 || Math.abs(offY - s.offY) > 0.5 || s.w !== W || s.h !== H) {
      camera.setViewOffset(W, H, offX, offY, W, H);
      s.offX = offX;
      s.offY = offY;
      s.w = W;
      s.h = H;
      dirty = true;
    }
    if (dirty) camera.updateProjectionMatrix();
  }, -1);

  return null;
}
