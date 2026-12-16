// Hydraulic flow — vertex stage.
// `aDist` is the arc length (metres) along the hose / cylinder axis, baked into the
// geometry at build time so pulse spacing is identical on every line regardless of
// its length or tessellation. The circuit index in `aPart.z` selects this line's
// live pressure and flow phase, so every hose on the machine is one draw call.

attribute float aDist;
uniform float uPressures[CIRCUIT_COUNT];
uniform float uFlowPhases[CIRCUIT_COUNT];

varying float vDist;
varying float vPressure;
varying float vFlowPhase;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vWorld;

void main() {
  int circuit = int(aPart.z + 0.5);
  vPressure = uPressures[circuit];
  vFlowPhase = uFlowPhases[circuit];
  vDist = aDist;
  vec3 p = pivotPoint(position);
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalize(normalMatrix * pivotDirection(normal));
  gl_Position = projectionMatrix * mv;
}
