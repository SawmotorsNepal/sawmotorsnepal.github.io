// Hydraulic flow — fragment stage.
//
// vFlowPhase  integrated on the CPU each frame: phase += dt · speed · direction.
//             Integrating (instead of uTime · speed) lets flow speed and direction
//             change continuously as the actuator velocity changes — no popping
//             when a cylinder reverses from extend to retract.
// vPressure   0..1 live circuit load (from actuator velocity + static load).
// uFocus      0..1 chapter emphasis (Chapter 2 "x-ray" drives this to 1).
//
// SLEEVE      compiled variant for the translucent additive sheath drawn over
//             cylinder barrels; HOSE variant (default) is opaque.

uniform float uTime;
uniform float uFocus;
uniform vec3 uColorIdle;
uniform vec3 uColorHot;
uniform vec3 uBase;

varying float vDist;
varying float vPressure;
varying float vFlowPhase;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vWorld;

uniform float uHoseCut;   // engine bay opening, see blueprint.fn.frag.glsl
uniform vec3 uCutMin;
uniform vec3 uCutMax;

void main() {
  if (uHoseCut > 0.001 && all(greaterThan(vWorld, uCutMin)) && all(lessThan(vWorld, uCutMax + vec3(0.0, 0.35, 0.0)))
      && vWorld.x < mix(uCutMin.x - 0.3, uCutMax.x + 0.3, uHoseCut)) discard;

  // Pulse train in world metres: sharp leading edge + long tail reads as direction.
  float s = vDist * 2.4 - vFlowPhase;
  float cell = fract(s);
  float pulse = smoothstep(0.0, 0.07, cell) * (1.0 - smoothstep(0.07, 0.62, cell));

  // Fine turbulent shimmer that only shows under pressure.
  float shimmer = 0.5 + 0.5 * sin(vDist * 31.0 - vFlowPhase * 7.0 + uTime * 0.7);

  vec3 N = normalize(vNormalV);
  vec3 V = normalize(vViewPos);
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.2);

  vec3 hot = mix(uColorIdle, uColorHot, smoothstep(0.15, 0.95, vPressure));
  float energy = mix(0.25, 1.0, vPressure);
  // Outside Chapter 2 (low uFocus) the lines read as plain matte-black hoses with
  // only a faint hint of flow; in Chapter 2 they light up fully.
  float emphasis = mix(0.05, 1.8, uFocus);
  float glow = (pulse * (0.25 + 0.95 * vPressure) + shimmer * 0.12 * vPressure) * emphasis;
  float rim = fres * (0.03 + 1.05 * uFocus) * energy;

#ifdef SLEEVE
  float a = clamp(glow * 0.9 + rim * 0.6, 0.0, 1.0) * uFocus;
  gl_FragColor = vec4(hot * (glow + rim), a);
#else
  float lambert = 0.35 + 0.65 * clamp(dot(N, normalize(vec3(0.3, 0.8, 0.5))), 0.0, 1.0);
  // In the x-ray the hose itself glows faintly, so the gaps between pulses are not black.
  vec3 col = mix(uBase * lambert, uColorIdle * 0.42, smoothstep(0.3, 1.0, uFocus)) + hot * (glow + rim);
  gl_FragColor = vec4(col, 1.0);
#endif

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
