import { type ReactNode, type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { DoubleSide, MeshBasicMaterial, RingGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { figuresOf } from '../../../../data/tractors';
import { arcPoints, geo, plate, sheet } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { JointPin } from '../../parts/Details';
import type { Layout } from './tractorLayout';
import { turning } from './turning';

const zs = [1, -1] as const;

/** Height of the top pin above the lower pins, and the gearbox input, at body size 1. */
export const MAST = { x: -0.03, y: 0.47 } as const;
export const INPUT = { x: -0.3, y: 0.36 } as const;
export const ROTOR = { x: -0.5, y: 0.0, r: 0.225 } as const;

/** Working width: what the leaflet recommends, where it does, else the tractor's own width. */
export const implementWidth = (L: Layout) => (L.model.rotavatorFt ? L.model.rotavatorFt * 0.3048 : Math.min(1.75, L.width * 0.94));

/**
 * Rotary tiller on the three-point linkage. It stands in for any implement: the leaflets
 * give the lift capacity and the PTO speed, not the tool. Origin: the two lower pins.
 * `rotor` carries the blades and is turned by the rig.
 */
export function Rotavator({ L, rotor }: { L: Layout; rotor: (blades: ReactNode) => ReactNode }) {
  const mats = useMats();
  const { q } = L;
  const W = implementWidth(L);
  const half = L.link.half;
  const r = ROTOR.r * q;
  const x = ROTOR.x * q;
  const y = ROTOR.y * q;
  const flanges = Math.max(5, Math.round(W / 0.21));
  return (
    <group>
      {/* A-frame with the three pins */}
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={plate([[-0.06 * q, -0.06 * q, 0.03], [0.04 * q, -0.06 * q, 0.03], [0.04 * q, 0.07 * q, 0.03], [-0.14 * q, 0.2 * q, 0.02], [-0.22 * q, 0.2 * q, 0.02], [-0.2 * q, 0.02 * q, 0.03]], 0.022, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, s * (half - 0.05)]} />
          <mesh geometry={geo.cylZ(0.016 * q, 0.15, 18)} material={mats.steel} position={[0, 0, s * half]} />
          <mesh geometry={plate([[-0.2 * q, 0.16 * q, 0.02], [-0.12 * q, 0.16 * q, 0.02], [MAST.x * q + 0.03, MAST.y * q + 0.04, 0.03], [MAST.x * q - 0.04, MAST.y * q + 0.04, 0.03]], 0.018, { bevel: 0.005, lean: [0.16 * q, s * 0.12 * q, MAST.y * q, s * 0.04 * q] })} material={mats.blackGloss} />
        </group>
      ))}
      <mesh geometry={geo.cylZ(0.015 * q, 0.15 * q, 18)} material={mats.steel} position={[MAST.x * q, MAST.y * q, 0]} />
      {/* main beam, gearbox, hood over the blades */}
      <mesh geometry={geo.box(0.09 * q, 0.09 * q, W - 0.06, 0.012)} material={mats.paint} position={[-0.18 * q, 0.2 * q, 0]} />
      <mesh geometry={geo.box(0.22 * q, 0.22 * q, 0.2 * q, 0.03)} material={mats.graphite} position={[(INPUT.x - 0.12) * q, INPUT.y * q, 0]} />
      <mesh geometry={geo.cylZ(0.034 * q, 0.1 * q, 20)} material={mats.steel} position={[INPUT.x * q, INPUT.y * q, 0]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={geo.cylZ(0.042 * q, W / 2, 24)} material={mats.graphite} position={[(INPUT.x - 0.12) * q, INPUT.y * q, W / 4]} />
      <mesh geometry={sheet(arcPoints(x, y, r + 0.06 * q, 10, 172, 20), 0.014, W)} material={mats.paint} />
      {/* levelling board behind the rotor */}
      <mesh geometry={sheet([[x - r - 0.055 * q, y + 0.04 * q], [x - r - 0.1 * q, y - 0.06 * q], [x - r - 0.17 * q, y - 0.14 * q], [x - r - 0.25 * q, y - 0.18 * q]], 0.012, W - 0.04)} material={mats.paint} />
      {zs.map((s) => (
        <group key={`e${s}`} position={[0, 0, s * (W / 2)]}>
          <mesh geometry={plate([[x + r + 0.04 * q, y + 0.02 * q, 0.04], ...arcPoints(x, y, r + 0.07 * q, 10, 170, 12), [x - r - 0.02 * q, y - 0.1 * q, 0.04], [x + r * 0.7, y - 0.12 * q, 0.06]], s > 0 ? 0.05 : 0.02, { bevel: 0.006 })} material={s > 0 ? mats.graphite : mats.paint} />
          {/* depth skid */}
          <mesh geometry={geo.box(0.42 * q, 0.02, 0.045, 0.006)} material={mats.steel} position={[x, y - r * 0.94, s * 0.035]} />
          <mesh geometry={geo.box(0.04, 0.22 * q, 0.014, 0.004)} material={mats.blackGloss} position={[x + 0.12 * q, y - 0.08 * q, s * 0.035]} />
        </group>
      ))}
      <group position={[x, y, 0]}>
        {rotor(
          <>
            <mesh geometry={geo.cylZ(0.04 * q, W - 0.05, 24)} material={mats.graphite} />
            {Array.from({ length: flanges }, (_, i) => {
              const z = -W / 2 + 0.09 + (i * (W - 0.18)) / (flanges - 1);
              return (
                <group key={i} position={[0, 0, z]} rotation={[0, 0, i * 0.52]}>
                  <mesh geometry={geo.cylZ(0.1 * q, 0.012, 24)} material={mats.blackGloss} />
                  {[0, 1, 2, 3].map((k) => (
                    <group key={k} rotation={[0, 0, (k * Math.PI) / 2]}>
                      <mesh geometry={plate([[0.06 * q, -0.022 * q, 0.005], [r * 0.82, -0.026 * q, 0.02], [r, 0.03 * q, 0.02], [r * 0.9, 0.034 * q, 0.01], [r * 0.74, 0.018 * q, 0.02], [0.06 * q, 0.022 * q, 0.005]], 0.011, { bevel: 0.002 })} material={mats.steel} position={[0, 0, k % 2 ? 0.012 : -0.012]} />
                      <mesh geometry={geo.box(0.011, 0.055 * q, 0.06, 0.002)} material={mats.steel} position={[r * 0.96, 0.004, (k % 2 ? 1 : -1) * 0.036]} />
                    </group>
                  ))}
                </group>
              );
            })}
          </>,
        )}
      </group>
    </group>
  );
}

/** Trailer hitch: clevis with a drop pin on the drawbar, or the rotating kind of the larger models. */
export function TrailerHitch({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, rearX } = L;
  const x = rearX - 0.34 * q;
  const y = 0.4 * q;
  const rotating = /rotating|Standard/.test(L.model.trailerHitch ?? '');
  return (
    <group>
      <mesh geometry={plate([[x + 0.04, y - 0.08 * q, 0.02], [x + 0.04, y + 0.16 * q, 0.02], [x - 0.03, y + 0.16 * q, 0.02], [x - 0.05, y - 0.08 * q, 0.03]], 0.24 * q, { bevel: 0.01 })} material={mats.blackGloss} />
      {rotating && <mesh geometry={geo.cylZ(0.06 * q, 0.06, 28)} material={mats.graphite} position={[x - 0.06, y, 0]} rotation={[0, Math.PI / 2, 0]} />}
      {[0.045, -0.045].map((dy) => (
        <mesh key={dy} geometry={plate([[x - 0.06, -0.06 * q], ...arcPoints(x - 0.2 * q, 0, 0.06 * q, 270, 90, 10), [x - 0.06, 0.06 * q]], 0.024, { bevel: 0.005 })} material={mats.blackGloss} position={[0, y + dy * q, 0]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      <mesh geometry={geo.cylY0(0.017 * q, 0.2 * q, 16)} material={mats.steel} position={[x - 0.2 * q, y - 0.08 * q, 0]} />
      <mesh geometry={geo.torus(0.034 * q, 0.007)} material={mats.steel} position={[x - 0.2 * q, y + 0.15 * q, 0]} />
      <JointPin position={[x + 0.01, y + 0.12 * q, 0]} width={0.27 * q} radius={0.018} boss="blackGloss" />
    </group>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Turning circle
// ─────────────────────────────────────────────────────────────────────────────

export interface CircleHandle {
  /** Weight of the drawing, 0 … 1. */
  set(weight: number): void;
}

const CYAN = '#36c6ff';

function ring(radius: number, dashed: boolean): BufferGeometry {
  const line = dashed ? 0.022 : 0.034;
  if (!dashed) return new RingGeometry(radius - line, radius + line, 160);
  const n = 72;
  const parts = Array.from({ length: n }, (_, i) => new RingGeometry(radius - line, radius + line, 3, 1, (i / n) * Math.PI * 2, ((Math.PI * 2) / n) * 0.55));
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Published turning circles on the ground, to the left: dashed without brakes, which is the
 * one the tractor drives, and solid with one rear wheel braked.
 */
export function TurningCircle({ L, ref }: { L: Layout; ref: Ref<CircleHandle> }) {
  const material = useMemo(() => new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, visible: false, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false }), []);
  const last = useRef(0);
  const rings = useMemo(() => {
    const { withBrakes, withoutBrakes } = figuresOf(L.model, L.drive).turningMm;
    return [withBrakes && true, withoutBrakes && false].flatMap((braked) => {
      if (braked === undefined) return [];
      const t = turning(L, 'l', braked)!;
      return [{ braked, z: -t.centre, geometry: ring(t.radius, !braked) }];
    });
  }, [L]);
  useEffect(() => () => rings.forEach((r) => r.geometry.dispose()), [rings]);
  useEffect(() => () => material.dispose(), [material]);
  useImperativeHandle(
    ref,
    () => ({
      set(weight) {
        if (Math.abs(weight - last.current) < 0.002) return;
        last.current = weight;
        material.opacity = weight * 0.9;
        material.visible = weight > 0.01;
      },
    }),
    [material],
  );
  return (
    <>
      {rings.map((r) => (
        <mesh key={String(r.braked)} geometry={r.geometry} material={material} position={[L.rearX, 0.012, r.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2} />
      ))}
    </>
  );
}
