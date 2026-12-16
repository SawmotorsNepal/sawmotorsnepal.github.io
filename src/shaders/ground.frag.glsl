// Studio floor: 1 m / 5 m anti-aliased grid, soft light pool under the machine and
// distance fade to transparent, so the floor melts into the real background with
// no visible horizon line.
// uOpacity drops in the backhoe dig chapter so the below-ground dig is visible.
// uSlide moves the grid under a machine that drives straight ahead (metres).

uniform vec3 uFloor;
uniform vec3 uLine;
uniform vec2 uFocus;
uniform float uFade;
uniform float uOpacity;
uniform float uSlide;

varying vec3 vWorld;

float gridLine(vec2 p) {
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(1e-4));
  return 1.0 - min(min(g.x, g.y), 1.0);
}

void main() {
  vec2 p = vWorld.xz;
  float dist = length(p - uFocus);
  float fade = 1.0 - smoothstep(4.0, uFade, dist);

  vec2 q = vec2(p.x + uSlide, p.y);
  float minor = gridLine(q);
  float major = gridLine(q / 5.0);
  float pool = exp(-dist * dist / 45.0);

  // Studio floor: a lit pool under the machine so contact / key-light shadows read.
  vec3 col = uFloor * (0.45 + pool * 1.25);
  col += uLine * (minor * 0.16 + major * 0.34) * fade;

  gl_FragColor = vec4(col, uOpacity * fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
