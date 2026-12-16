// Exhaust plume: camera-facing puffs that leave the stack, slow down, spread and rise.
// `aSeed` = (start time, swirl, size, side drift), all 0..1. No CPU work per puff.
attribute vec4 aSeed;

uniform float uTime;
uniform float uLevel;
uniform vec3 uOrigin;
uniform vec3 uDirection;

varying vec2 vPuff;
varying float vLife;
varying float vSeed;

void main() {
  float life = fract(uTime * 0.42 + aSeed.x);
  float t = 1.0 - pow(1.0 - life, 2.0); // fast out of the pipe, then drag
  float angle = aSeed.y * 6.2832 + life * 2.2;

  vec3 centre = uOrigin + uDirection * t * 0.75;
  centre.y += life * life * 1.15;
  centre.x += cos(angle) * 0.16 * life + (aSeed.w - 0.5) * 0.3 * life;
  centre.z += sin(angle) * 0.16 * life;

  float size = mix(0.045, 0.34, t) * (0.75 + aSeed.z * 0.5);
  vec4 mv = modelViewMatrix * vec4(centre, 1.0);
  mv.xy += position.xy * size;

  vPuff = position.xy;
  vLife = life;
  vSeed = aSeed.y;
  gl_Position = uLevel < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}
