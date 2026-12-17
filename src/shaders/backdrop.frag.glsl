// Studio backdrop: a soft pool of light on the wall behind the machine, so dark parts
// (tyres, chassis, boom sections) keep a readable outline. It falls back to the page's
// own background colour at the edges, where the panels are.

uniform vec3 uBase;
uniform vec3 uGlow;
uniform vec2 uCentre; // 0..1 screen position of the subject
uniform float uAspect;
uniform float uSpan; // 1 on the page; more where a picture shows more than the stage

varying vec2 vScreen;

float noise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 d = vScreen - uCentre;
  d.x *= uAspect;
  float r = length(d * vec2(0.82, 1.15)) * uSpan;
  float pool = exp(-r * r * 5.2);
  vec3 col = mix(uBase, uGlow, pool);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  // One 8-bit step of ordered noise hides the banding of a dark gradient.
  gl_FragColor.rgb += (noise(gl_FragCoord.xy) - 0.5) / 255.0;
}
