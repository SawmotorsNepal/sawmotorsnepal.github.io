import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { DoubleSide, MeshBasicMaterial, PlaneGeometry, RingGeometry, type Group, type Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stage } from '../../../lib/stage';

export interface RingsHandle {
  /** Weight of the drawing (0 … 1), live radius of the hook in metres, angle of the boom in radians. */
  set(weight: number, radius: number, slew: number): void;
}

const CYAN = '#36c6ff';
const flat = (opacity: number) => new MeshBasicMaterial({ color: CYAN, transparent: true, opacity, visible: false, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false });

/**
 * Seen from above while a crane slews: rings on the ground at radii of its load table, and a
 * bright one under the hook that grows and shrinks with the boom.
 */
export function ReachRings({ ref, x, radii }: { ref?: Ref<RingsHandle>; /** Slewing centre. */ x: number; radii: readonly number[] }) {
  const faint = useMemo(() => flat(0), []);
  const bright = useMemo(() => flat(0), []);
  const live = useRef<Mesh>(null);
  const arm = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const key = radii.join();
  const scale = useMemo(() => {
    const rings = key.split(',').map(Number).map((r) => new RingGeometry(r - 0.014, r + 0.014, 128));
    const merged = mergeGeometries(rings)!;
    rings.forEach((g) => g.dispose());
    return merged;
  }, [key]);
  const unit = useMemo(() => new RingGeometry(0.994, 1.006, 160), []);
  const line = useMemo(() => new PlaneGeometry(1, 0.05).translate(0.5, 0, 0), []);
  useEffect(() => () => scale.dispose(), [scale]);
  useEffect(
    () => () => {
      for (const g of [unit, line, faint, bright]) g.dispose();
    },
    [unit, line, faint, bright],
  );

  useImperativeHandle(
    ref,
    () => ({
      set(weight, radius, slew) {
        const shown = stage.aids && weight > 0.01;
        for (const m of [faint, bright]) m.visible = shown;
        if (!shown) return;
        faint.opacity = weight * 0.26;
        bright.opacity = weight * 0.9;
        live.current?.scale.set(radius, radius, 1);
        beam.current?.scale.set(radius, 1, 1);
        if (arm.current) arm.current.rotation.z = slew;
      },
    }),
    [faint, bright],
  );

  return (
    <group position={[x, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh geometry={scale} material={faint} renderOrder={2} />
      <mesh ref={live} geometry={unit} material={bright} renderOrder={2} />
      <group ref={arm}>
        <mesh ref={beam} geometry={line} material={bright} renderOrder={2} />
      </group>
    </group>
  );
}
