import { stage } from '../../../lib/stage';
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import { PlaneGeometry, type Mesh, type ShaderMaterial } from 'three';
import { createEnvelopeMaterial } from '../../../shaders/materials';

export interface EnvelopeParams {
  pivot: readonly [number, number];
  rMin: number;
  rMax: number;
  aMin: number;
  aMax: number;
  vLines: readonly number[];
  hLines: readonly number[];
}

export interface EnvelopeHandle {
  /** Per-frame live values (written from the rig's useFrame). */
  update(live: { rCur: number; aCur: number; tipU: number; tipV: number; reveal: number; opacity: number; activeVLine: number }): void;
}

let material: ShaderMaterial | null = null;

/** One envelope is on stage at a time, so every rig shares (and never recompiles) it. */
export const envelopeMaterial = (): ShaderMaterial => (material ??= createEnvelopeMaterial());

interface Props {
  ref?: Ref<EnvelopeHandle>;
  /** Plane-space rectangle (metres) the quad covers. */
  origin: readonly [number, number];
  size: readonly [number, number];
  params: EnvelopeParams;
  position?: readonly [number, number, number];
  rotationY?: number;
}

/**
 * Custom-GLSL reach / height envelope projected in the working plane. The quad's
 * UVs map onto plane-space metres, so the shader draws arcs, chart radii and
 * reference heights at true scale against the rig.
 */
export function WorkingEnvelope({ ref, origin, size, params, position = [0, 0, 0], rotationY = 0 }: Props) {
  const material = envelopeMaterial();
  const geometry = useMemo(() => new PlaneGeometry(size[0], size[1]), [size]);
  const mesh = useRef<Mesh>(null);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // Static (per-config) uniforms.
  useLayoutEffect(() => {
    const u = material.uniforms;
    u.uOrigin.value = [origin[0], origin[1]];
    u.uSize.value = [size[0], size[1]];
    u.uPivot.value = [params.pivot[0], params.pivot[1]];
    u.uRMin.value = params.rMin;
    u.uRMax.value = params.rMax;
    u.uAMin.value = params.aMin;
    u.uAMax.value = params.aMax;
    const v = new Array<number>(10).fill(0);
    params.vLines.slice(0, 10).forEach((x, i) => (v[i] = x));
    u.uVLines.value = v;
    u.uVLineCount.value = Math.min(params.vLines.length, 10);
    const h = new Array<number>(4).fill(0);
    params.hLines.slice(0, 4).forEach((y, i) => (h[i] = y));
    u.uHLines.value = h;
    u.uHLineCount.value = Math.min(params.hLines.length, 4);
  }, [material, origin, size, params]);

  useImperativeHandle(
    ref,
    () => ({
      update(live) {
        const u = material.uniforms;
        u.uRCur.value = live.rCur;
        u.uACur.value = live.aCur;
        u.uTip.value[0] = live.tipU;
        u.uTip.value[1] = live.tipV;
        u.uReveal.value = live.reveal;
        u.uOpacity.value = live.opacity;
        u.uVLineActive.value = live.activeVLine;
        if (mesh.current) mesh.current.visible = stage.aids && live.opacity > 0.005;
      },
    }),
    [material],
  );

  return (
    <group position={position as [number, number, number]} rotation={[0, rotationY, 0]}>
      <mesh
        ref={mesh}
        geometry={geometry}
        material={material}
        position={[origin[0] + size[0] / 2, origin[1] + size[1] / 2, 0]}
        renderOrder={5}
        frustumCulled={false}
        visible={false}
      />
    </group>
  );
}
