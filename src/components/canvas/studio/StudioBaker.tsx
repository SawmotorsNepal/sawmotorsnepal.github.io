import { useLayoutEffect, useMemo } from 'react';
import { createPortal, useThree } from '@react-three/fiber';
import { PMREMGenerator, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ATLAS, STUDIO_LEVELS, STUDIO_MAX, tile } from './atlas';
import { StudioLights } from './StudioLights';

/**
 * Development tool. Open the dev server with `#bake-studio`: it renders <StudioLights>,
 * filters them for every roughness and downloads the result. Save that file as
 * `src/assets/studio-lights.webp`.
 */
export default function StudioBaker() {
  const gl = useThree((s) => s.gl);
  const studio = useMemo(() => new Scene(), []);

  useLayoutEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const filtered = pmrem.fromScene(studio, 0, 0.1, 100);
    pmrem.dispose();

    const target = new WebGLRenderTarget(ATLAS.width, ATLAS.height, { depthBuffer: false });
    const material = new ShaderMaterial({
      uniforms: { uEnv: { value: filtered.texture }, uTile: { value: new Vector4() }, uFace: { value: 0 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform samplerCube uEnv;
        uniform vec4 uTile; // x, y, size, level
        uniform int uFace;
        void main() {
          vec2 p = (gl_FragCoord.xy - uTile.xy) / uTile.z * 2.0 - 1.0;
          vec3 d = uFace == 0 ? vec3(1.0, -p.y, -p.x) : uFace == 1 ? vec3(-1.0, -p.y, p.x)
                 : uFace == 2 ? vec3(p.x, 1.0, p.y) : uFace == 3 ? vec3(p.x, -1.0, -p.y)
                 : uFace == 4 ? vec3(p.x, -p.y, 1.0) : vec3(-p.x, -p.y, -1.0);
          vec3 c = textureLod(uEnv, d, uTile.w).rgb / ${STUDIO_MAX.toFixed(1)};
          gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new FullScreenQuad(material);
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    for (let level = 0; level < STUDIO_LEVELS; level++) {
      for (let face = 0; face < 6; face++) {
        const { x, y, size } = tile(level, face);
        material.uniforms.uTile.value.set(x, y, size, level);
        material.uniforms.uFace.value = face;
        target.viewport.set(x, y, size, size);
        gl.setRenderTarget(target);
        quad.render(gl);
      }
    }
    const pixels = new Uint8ClampedArray(ATLAS.width * ATLAS.height * 4);
    gl.readRenderTargetPixels(target, 0, 0, ATLAS.width, ATLAS.height, pixels);
    gl.setRenderTarget(null);
    gl.autoClear = autoClear;
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255; // the gaps between the tiles

    const canvas = document.createElement('canvas');
    canvas.width = ATLAS.width;
    canvas.height = ATLAS.height;
    // Row 0 of the texture is row 0 of the picture; StudioEnvironment reads it the same way.
    canvas.getContext('2d')!.putImageData(new ImageData(pixels, ATLAS.width, ATLAS.height), 0, 0);
    const link = document.createElement('a');
    link.download = 'studio-lights.webp';
    link.href = canvas.toDataURL('image/webp', 1); // quality 1 is lossless
    link.click();
    (window as unknown as { __studioAtlas: string }).__studioAtlas = link.href;

    filtered.dispose();
    target.dispose();
    material.dispose();
    quad.dispose();
  }, [gl, studio]);

  return createPortal(<StudioLights />, studio);
}
