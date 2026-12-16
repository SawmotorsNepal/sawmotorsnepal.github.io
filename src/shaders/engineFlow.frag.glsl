// Engine bay flows — fragment stage. See the vertex stage for the two variants.
//
// vKind  0 coolant  blue where cold, through violet, to orange-red past the cylinders;
//                   a hose stays visible (dark rubber) when its scene is not on stage
//        1 gas      smoke grey → dull orange → white-hot as it leaves the cylinders
//        2 air      pale cyan; deeper blue once the turbocharger has compressed it
//        3 power    amber: the rotation that leaves the crankshaft
//
// Pulses travel with the flow. They have a steep front and a long tail, so the
// direction reads even in a still image.

uniform float uCut; // 0 = hood closed, 1 = engine bay open

varying vec3 vNormalV;
varying vec3 vViewPos;

#ifdef GLOW
varying vec4 vGlow;
#else
varying float vDist;
varying float vHeat;
varying float vFlow;
varying float vPhase;
varying float vKind;
varying float vLevel;

vec3 ramp(vec3 a, vec3 b, vec3 c, float t) {
  return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, t * 2.0 - 1.0);
}

vec3 tintOf(float kind, float t) {
  if (kind < 0.5) return ramp(vec3(0.007, 0.305, 1.0), vec3(0.434, 0.095, 0.687), vec3(1.0, 0.069, 0.006), t);
  if (kind < 1.5) return ramp(vec3(0.2, 0.18, 0.18), vec3(0.85, 0.12, 0.01), vec3(1.0, 0.55, 0.16), t);
  if (kind < 2.5) return mix(vec3(0.36, 0.78, 1.0), vec3(0.1, 0.24, 1.0), t);
  return vec3(1.0, 0.42, 0.03);
}

// Interleaved gradient noise: an even dissolve without sorting or blending.
float dither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
#endif

void main() {
  vec3 N = normalize(vNormalV);
  vec3 V = normalize(vViewPos);
  float facing = clamp(abs(dot(N, V)), 0.0, 1.0);

#ifdef GLOW
  float rim = pow(1.0 - facing, 2.4);
  gl_FragColor = vec4(vGlow.rgb * (0.018 + rim * 0.42 + vGlow.a * (0.35 + 0.65 * facing)) * uCut, 1.0);
#else
  float isHose = step(vKind, 0.5);
  if (isHose < 0.5 && vLevel < dither(gl_FragCoord.xy)) discard;

  float cell = fract(vDist * 7.0 - vPhase);
  float slug = smoothstep(0.0, 0.12, cell) * (1.0 - smoothstep(0.12, 0.8, cell));

  float body = 0.42 + 0.58 * facing; // rounder than a flat fill
  float level = mix(0.14, 0.72, vFlow) + slug * 1.25 * vFlow;
  // Wet highlight along the top of the tube (liquids only).
  float gloss = pow(clamp(dot(N, normalize(vec3(0.25, 0.85, 0.45))), 0.0, 1.0), 18.0) * 0.5 * isHose;

  vec3 live = tintOf(vKind, vHeat) * body * level * 1.35 + vec3(gloss) * mix(0.25, 1.0, vFlow);
  vec3 rubber = vec3(0.016, 0.018, 0.021) * (0.5 + facing) + vec3(gloss * 0.16);
  gl_FragColor = vec4(mix(rubber, live, mix(1.0, vLevel, isHose)), 1.0);
#endif

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
