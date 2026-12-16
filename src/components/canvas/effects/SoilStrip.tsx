import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { BufferAttribute, BufferGeometry, type Mesh, type ShaderMaterial } from 'three';
import { createCompactionMaterial } from '../../../shaders/materials';

export interface SoilHandle {
  /** Per-frame live values (written from the rig's useFrame). */
  update(live: { roll: number; phase: number; vibration: number; force: number; effort: number; opacity: number }): void;
}

let material: ShaderMaterial | null = null;
/** Compiled with the other stage materials, so Chapter 3 never hitches. */
export const soilMaterial = (): ShaderMaterial => (material ??= createCompactionMaterial());

const LENGTH = 5.2;
const DEPTH = 1.5;

/** Top of the strip and its cut face, as one grid with an `aFace` flag (see compaction.vert). */
function stripGeometry(near: number, far: number): BufferGeometry {
  const columns = 168;
  const positions: number[] = [];
  const faces: number[] = [];
  const index: number[] = [];
  const grid = (rows: number, face: number, at: (x: number, t: number) => [number, number, number]) => {
    const start = positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        positions.push(...at(-LENGTH + (2 * LENGTH * i) / columns, j / rows));
        faces.push(face);
      }
    }
    const row = columns + 1;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = start + j * row + i;
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  };
  grid(1, 0, (x, t) => [x, 0, far + (near - far) * t]);
  grid(8, 1, (x, t) => [x, -t, near]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('aFace', new BufferAttribute(new Float32Array(faces), 1));
  g.setIndex(index);
  return g;
}

/**
 * A strip of soil under the machine, cut open along the near edge of the drum (Chapter 3 of
 * the compactor). Loose soil ahead, packed soil behind, pressure and waves in between.
 */
export function SoilStrip({ ref, drumX, drumRadius, halfWidth, pads }: { ref?: Ref<SoilHandle>; drumX: number; drumRadius: number; halfWidth: number; pads: boolean }) {
  const m = soilMaterial();
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => stripGeometry(halfWidth + 0.06, -halfWidth - 0.8), [halfWidth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    const u = m.uniforms;
    u.uDrumX.value = drumX;
    u.uDrumR.value = drumRadius;
    u.uHalfWidth.value = halfWidth;
    u.uLength.value = LENGTH;
    u.uDepth.value = DEPTH;
    u.uPads.value = pads ? 1 : 0;
  }, [m, drumX, drumRadius, halfWidth, pads]);

  useImperativeHandle(
    ref,
    () => ({
      update(live) {
        const u = m.uniforms;
        u.uRoll.value = live.roll;
        u.uPhase.value = live.phase;
        u.uVibration.value = live.vibration;
        u.uForce.value = live.force;
        u.uEffort.value = live.effort;
        u.uOpacity.value = live.opacity;
        if (mesh.current) mesh.current.visible = live.opacity > 0.005;
      },
    }),
    [m],
  );

  return <mesh ref={mesh} geometry={geometry} material={m} frustumCulled={false} renderOrder={-0.5} visible={false} />;
}
