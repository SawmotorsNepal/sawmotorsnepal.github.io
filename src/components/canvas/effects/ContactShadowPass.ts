import {
  CustomBlending,
  Group,
  MaxEquation,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UniformsUtils,
  WebGLRenderTarget,
  type BufferGeometry,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';
import { applyDepthPatch } from '../../../shaders/materials';
import type { BakedRig } from '../batch/bakeRig';

const SIZE = 30;
const FAR = 2.5;
const RESOLUTION = 256;
const BLUR = 2.2;

/**
 * Soft contact occlusion under tyres, pads and buckets: the rig is rendered from
 * just below the floor looking up, keeping the surface nearest the ground, then
 * blurred. Unlike a generic scene pass it draws only the merged rig (a few draw
 * calls) and runs only when a joint has moved.
 */
export class ContactShadowPass {
  readonly object = new Group();

  private readonly camera = new OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, 0, FAR);
  private readonly scene = new Scene();
  private readonly target = new WebGLRenderTarget(RESOLUTION, RESOLUTION, { depthBuffer: false });
  private readonly scratch = new WebGLRenderTarget(RESOLUTION, RESOLUTION, { depthBuffer: false });
  private readonly plane: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly blurH = new ShaderMaterial({
    ...HorizontalBlurShader,
    uniforms: UniformsUtils.clone(HorizontalBlurShader.uniforms),
    depthTest: false,
    depthWrite: false,
  });
  private readonly blurV = new ShaderMaterial({
    ...VerticalBlurShader,
    uniforms: UniformsUtils.clone(VerticalBlurShader.uniforms),
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new FullScreenQuad();
  private readonly depth = applyDepthPatch(
    new MeshDepthMaterial({
      depthTest: false,
      depthWrite: false,
      // Keep the darkest (nearest to the floor) value regardless of draw order.
      blending: CustomBlending,
      blendEquation: MaxEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    }),
    'contact',
    (source) => source.replace('vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'vec4( vec3( 0.0 ), 1.0 - fragCoordZ );'),
  );
  private rig: BakedRig | null = null;

  constructor(opacity: number) {
    this.object.name = 'contact-shadows';
    this.object.rotation.x = Math.PI / 2;
    this.object.position.y = 0.006;
    this.plane = new Mesh(
      new PlaneGeometry(SIZE, SIZE).rotateX(Math.PI / 2),
      new MeshBasicMaterial({ map: this.target.texture, transparent: true, opacity, depthWrite: false }),
    );
    this.plane.scale.set(1, -1, 1);
    this.plane.rotation.x = -Math.PI / 2;
    this.object.add(this.plane, this.camera);
    this.object.updateMatrixWorld(true);
  }

  /** Start compiling this pass's shaders (and other off-screen ones) in the background. */
  compileAsync(gl: WebGLRenderer, speck: BufferGeometry): Promise<unknown> {
    const flat = speck.clone().deleteAttribute('normal'); // FullScreenQuad has no normals
    const group = new Group();
    group.add(new Mesh(speck, this.depth), new Mesh(flat, this.blurH), new Mesh(flat, this.blurV));
    gl.setRenderTarget(this.target); // shaders differ between off-screen and canvas output
    const done = gl.compileAsync(group, this.camera, this.scene);
    gl.setRenderTarget(null);
    return done;
  }

  render(gl: WebGLRenderer, rig: BakedRig): void {
    if (rig !== this.rig) {
      this.rig = rig;
      this.scene.clear();
      for (const geometry of rig.casters) {
        const mesh = new Mesh(geometry, this.depth);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        this.scene.add(mesh);
      }
    }
    // The main render owns the shadow map; don't let this pass consume its update.
    const pending = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false;
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.camera);
    this.blur(gl, BLUR);
    this.blur(gl, BLUR * 0.4);
    gl.setRenderTarget(null);
    gl.shadowMap.needsUpdate = pending;
  }

  private blur(gl: WebGLRenderer, amount: number): void {
    this.blurH.uniforms.tDiffuse.value = this.target.texture;
    this.blurH.uniforms.h.value = amount / 256;
    this.quad.material = this.blurH;
    gl.setRenderTarget(this.scratch);
    this.quad.render(gl);
    this.blurV.uniforms.tDiffuse.value = this.scratch.texture;
    this.blurV.uniforms.v.value = amount / 256;
    this.quad.material = this.blurV;
    gl.setRenderTarget(this.target);
    this.quad.render(gl);
  }

  dispose(): void {
    this.scene.clear();
    this.target.dispose();
    this.scratch.dispose();
    this.plane.geometry.dispose();
    this.plane.material.dispose();
    this.blurH.dispose();
    this.blurV.dispose();
    this.depth.dispose();
    this.quad.dispose();
  }
}
