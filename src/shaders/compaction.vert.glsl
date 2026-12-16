// Soil strip under the compactor — vertex stage.
//
// One grid is bent into a block with two visible faces: the top (aFace = 0) and the cut
// along the near edge of the drum (aFace = 1). The surface height follows the drum: loose
// soil lies uLift higher ahead of it, hugs its curve, and is level behind it.

attribute float aFace;

uniform float uDrumX;
uniform float uDrumR;
uniform float uLift;
uniform float uDepth;

varying vec3 vPos;
varying float vFace;
varying float vSurface;

float surface(float x) {
  float d = x - uDrumX;
  if (d <= 0.0) return 0.0;
  float curve = uDrumR - sqrt(max(uDrumR * uDrumR - d * d, 0.0));
  // A small bow wave is pushed up where the drum meets the loose soil.
  float bow = 0.035 * exp(-pow((d - 0.46) / 0.13, 2.0));
  return min(curve, uLift + bow);
}

void main() {
  vec3 p = position;
  float top = surface(p.x);
  // On the cut face position.y runs from 0 (surface) to −1 (bottom).
  p.y = aFace > 0.5 ? mix(-uDepth, top, 1.0 + position.y) : top;
  vPos = p;
  vFace = aFace;
  vSurface = top;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
