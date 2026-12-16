// Engine bay flows — vertex stage.
//
// FLOW (default)  every pipe that carries something: coolant, air, exhaust gas, and the
//                 power leaving the crankshaft. One draw call. Each vertex knows its
//                 line (`aPart.z`); `uv.x` runs 0 → 1 from that line's inlet to its
//                 outlet, so heat can rise or fall ALONG the line, and `aDist` is the
//                 distance in metres so pulses keep the same spacing everywhere.
// GLOW            additive glass skins (block, pipes, after-treatment) and the burning
//                 charge in each cylinder. `aPart.z` selects the part's colour.

#ifdef GLOW
uniform vec4 uGlows[GLOW_COUNT]; // rgb = colour × level, a = how solid the fill is
varying vec4 vGlow;
#else
attribute float aDist;
uniform vec4 uLines[LINE_COUNT];  // inlet heat, outlet heat, flow, phase
uniform vec2 uKinds[LINE_COUNT];  // kind (see fragment stage), visibility

varying float vDist;
varying float vHeat;
varying float vFlow;
varying float vPhase;
varying float vKind;
varying float vLevel;
#endif

varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  int slot = int(aPart.z + 0.5);
  bool hidden;
#ifdef GLOW
  vGlow = uGlows[slot];
  hidden = vGlow.r + vGlow.g + vGlow.b < 0.004;
#else
  vec4 line = uLines[slot];
  vHeat = mix(line.x, line.y, uv.x);
  vFlow = line.z;
  vPhase = line.w;
  vKind = uKinds[slot].x;
  vLevel = uKinds[slot].y;
  vDist = aDist;
  hidden = vKind > 0.5 && vLevel < 0.01;
#endif
  vec4 mv = modelViewMatrix * vec4(pivotPoint(position), 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalize(normalMatrix * pivotDirection(normal));
  // A line that is switched off collapses outside the view instead of being drawn black.
  gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}
