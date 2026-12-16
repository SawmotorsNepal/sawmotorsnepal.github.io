// Injected before the lighting. While the body is a hologram, its paint is (almost) not
// visible, so skip the whole PBR evaluation: lights, shadows, reflections, clearcoat.
// The branch depends only on uniforms, so every pixel of a frame takes the same side.
if (uBpXray > 0.8 || uBpReveal < 0.001) {
  vec3 n = normalize(vNormal);
  float shade = 0.3 + 0.7 * clamp(dot(n, normalize(vec3(0.3, 0.8, 0.5))), 0.0, 1.0);
  gl_FragColor = blueprint(vec4(diffuseColor.rgb * shade, diffuseColor.a), n, vViewPosition);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return;
}
