// Exhaust plume: soft puffs, warm at the pipe and grey as they cool and thin out.
uniform float uLevel;

varying vec2 vPuff;
varying float vLife;
varying float vSeed;

void main() {
  float r = length(vPuff);
  // Uneven edge, different for each puff
  float a = atan(vPuff.y, vPuff.x);
  float edge = 0.82 + 0.1 * sin(a * 3.0 + vSeed * 19.0) + 0.08 * sin(a * 5.0 - vSeed * 31.0);
  float soft = 1.0 - smoothstep(0.1, edge, r);
  float alpha = soft * soft * smoothstep(0.0, 0.06, vLife) * pow(1.0 - vLife, 1.6) * 0.34 * uLevel;
  if (alpha < 0.003) discard;
  vec3 hot = vec3(1.0, 0.45, 0.14);
  vec3 cool = vec3(0.42, 0.45, 0.5);
  gl_FragColor = vec4(mix(hot, cool, smoothstep(0.0, 0.28, vLife)), alpha);
  #include <colorspace_fragment>
}
