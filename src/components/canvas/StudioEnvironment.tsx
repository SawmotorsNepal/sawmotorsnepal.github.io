import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import {
  HalfFloatType,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  NearestFilter,
  ShaderMaterial,
  Texture,
  Vector2,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import atlasUrl from '../../assets/studio-lights.webp';
import { STUDIO_LEVELS, STUDIO_MAX, STUDIO_SIZE, tile } from './studio/atlas';

/** Settles when the reflections are in place; the painted machine waits for it. */
export const studio = { ready: Promise.resolve() };

/** Empty environment map in the format of three's PMREMGenerator: one mip level per roughness. */
function createTarget() {
  const target = new WebGLCubeRenderTarget(STUDIO_SIZE, {
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: false,
    type: HalfFloatType,
    colorSpace: LinearSRGBColorSpace,
    depthBuffer: false,
  });
  const texture = target.texture as Texture & { isPMREMTexture: boolean };
  texture.name = 'studio';
  texture.mipmaps = Array.from({ length: STUDIO_LEVELS }, (_, i) => ({ width: STUDIO_SIZE >> i, height: STUDIO_SIZE >> i }) as never);
  texture.isPMREMTexture = true;
  return target;
}

/** Unpack the picture into the mip levels of the map. */
function unpack(gl: WebGLRenderer, picture: ImageBitmap, target: WebGLCubeRenderTarget) {
  const atlas = new Texture(picture);
  atlas.flipY = false;
  atlas.generateMipmaps = false;
  atlas.minFilter = atlas.magFilter = NearestFilter;
  atlas.needsUpdate = true;
  const offset = new Vector2();
  const material = new ShaderMaterial({
    name: 'studio-unpack',
    uniforms: { uAtlas: { value: atlas }, uOffset: { value: offset } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec2 uOffset;
      void main() {
        vec3 c = texelFetch(uAtlas, ivec2(uOffset + gl_FragCoord.xy), 0).rgb;
        gl_FragColor = vec4(pow(c, vec3(2.2)) * ${STUDIO_MAX.toFixed(1)}, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new FullScreenQuad(material);
  for (let level = 0; level < STUDIO_LEVELS; level++) {
    for (let face = 0; face < 6; face++) {
      const { x, y, size } = tile(level, face);
      offset.set(x, y);
      target.viewport.set(0, 0, size, size);
      gl.setRenderTarget(target, face, level);
      quad.render(gl);
    }
  }
  target.viewport.set(0, 0, STUDIO_SIZE, STUDIO_SIZE);
  gl.setRenderTarget(null);
  quad.dispose();
  material.dispose();
  atlas.dispose();
  picture.close();
}

/**
 * Procedural studio reflections (see studio/StudioLights.tsx), unpacked from a picture that
 * was baked during development. No HDR download, no filtering on the visitor's machine.
 */
export function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useLayoutEffect(() => {
    let alive = true;
    const target = createTarget();
    // In place from the start, because its presence is part of every painted shader.
    scene.environment = target.texture;
    studio.ready = fetch(atlasUrl)
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then((picture) => {
        if (alive) unpack(gl, picture, target);
      })
      .catch((error: unknown) => console.warn('Studio reflections are missing:', error));
    return () => {
      alive = false;
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene]);

  return null;
}
