// Same result as blueprint.early.frag.glsl inside the painted materials.
uniform float uAlpha;
varying vec4 vSurfA;
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  vec3 n = normalize(vNormal);
  float shade = 0.3 + 0.7 * clamp(dot(n, normalize(vec3(0.3, 0.8, 0.5))), 0.0, 1.0);
  gl_FragColor = blueprint(vec4(vSurfA.rgb * shade, uAlpha), n, vViewPosition);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
