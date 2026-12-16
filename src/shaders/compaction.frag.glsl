// Soil strip under the compactor — fragment stage.
//
//   • stones in finer soil, drawn as a Voronoi pattern that moves with the rolled distance
//   • voids between the stones close behind the drum, deeper with a higher setting
//   • pressure bulb under the drum, scaled with the total applied force
//   • waves that leave the contact line in step with the shaft inside the drum
//
// Depths and distances are illustrative: the leaflet publishes forces, not a compaction depth.

uniform float uDrumX;
uniform float uDrumR;
uniform float uHalfWidth;  // half the drum width
uniform float uDepth;
uniform float uLength;     // half the length of the strip
uniform float uRoll;       // distance rolled, shifts the soil
uniform float uPhase;      // turns of the vibration shaft
uniform float uVibration;  // 0 off … 1 highest amplitude
uniform float uForce;      // total applied force relative to the largest one
uniform float uEffort;     // how deep the soil behind the drum has been compacted, 0 … 1
uniform float uPads;       // 1 = pad foot drum: prints in the surface
uniform float uOpacity;
uniform vec3 uCold;
uniform vec3 uHot;

varying vec3 vPos;
varying float vFace;
varying float vSurface;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// x = distance to the nearest stone edge, y = random value of the stone.
vec2 stones(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash2(cell + g);
      vec2 r = g + 0.15 + 0.7 * o - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = o.x + o.y * 0.37;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return vec2(sqrt(d2) - sqrt(d1), fract(id * 7.31));
}

void main() {
  bool cut = vFace > 0.5;
  float depth = cut ? vSurface - vPos.y : 0.0;
  float behind = 1.0 - smoothstep(-0.12, 0.42, vPos.x - uDrumX);

  // How tightly the soil is packed here: full at the surface, fading with depth.
  float reach = mix(0.2, 0.95, uEffort);
  float packed = behind * (1.0 - smoothstep(reach * 0.45, reach, depth));

  // The soil moves backwards under the machine. Two layers: the placed soil with smaller
  // stones, and the coarser ground it lies on.
  vec2 q = vec2(vPos.x + uRoll, cut ? vPos.y : vPos.z * 1.02);
  float seam = 0.42 + 0.022 * sin(q.x * 3.1) + 0.012 * sin(q.x * 7.7 + 1.3);
  bool below = cut && depth > seam;
  float size = below ? 9.0 : 15.0;
  vec2 s = stones(q * size + (below ? 31.0 : 0.0));
  vec2 fine = stones(q * size * 3.1 + 17.0);

  float gap = mix(0.26, 0.05, packed);
  float stone = smoothstep(gap, gap + 0.12, s.x);
  float grit = smoothstep(0.1, 0.3, fine.x);

  vec3 soil = mix(vec3(0.055, 0.04, 0.028), vec3(0.15, 0.108, 0.07), grit * mix(0.45, 1.0, packed));
  vec3 rock = mix(vec3(0.2, 0.15, 0.105), vec3(0.42, 0.35, 0.27), s.y);
  vec3 col = mix(soil, rock, stone * mix(0.95, 0.8, packed));
  // Sub-base below the placed layer is darker and wetter.
  if (cut) {
    col *= below ? 0.6 : 1.0;
    col *= mix(1.0, 0.55, exp(-abs(depth - seam) * 70.0));
    col *= 1.0 - 0.45 * smoothstep(0.5, uDepth, depth);
    col += vec3(0.1, 0.08, 0.05) * (1.0 - smoothstep(0.0, 0.02, depth));
  } else {
    // Smooth and slightly bright where the drum has passed, rough ahead of it.
    float lane = 1.0 - smoothstep(uHalfWidth - 0.02, uHalfWidth + 0.04, abs(vPos.z));
    vec3 rolled = mix(vec3(0.2, 0.152, 0.108), vec3(0.25, 0.195, 0.14), grit * 0.5 + 0.25 * s.y);
    col = mix(col * 1.15, rolled, behind * lane * (1.0 - 0.55 * uPads));
    if (uPads > 0.5) {
      // Prints of the pads, in the same staggered rows as on the drum.
      vec2 c = vec2((vPos.x + uRoll) / 0.342, vPos.z / 0.262);
      c.x += 0.5 * mod(floor(c.y), 2.0);
      vec2 g = abs(fract(c) - 0.5);
      float hole = (1.0 - smoothstep(0.17, 0.22, g.x)) * (1.0 - smoothstep(0.22, 0.27, g.y));
      col = mix(col, vec3(0.045, 0.033, 0.024), hole * behind * lane);
    }
  }

  // Pressure under the contact line (static weight plus vibration).
  vec2 d = vec2(vPos.x - uDrumX, min(vPos.y, 0.0) - 0.02);
  float r = length(d);
  float down = clamp(-d.y / max(r, 1e-3), 0.0, 1.0);
  if (cut) {
    float bulb = uForce * down * down * exp(-r * 2.1);
    col += mix(uCold, uHot, smoothstep(0.15, 0.75, bulb * 1.6)) * bulb * 0.55;

    // Waves: crests run outwards, one per turn of the shaft.
    float w = fract(r * 3.4 - uPhase);
    float aa = fwidth(r * 3.4);
    float crest = smoothstep(0.0, 0.1 + aa, w) * (1.0 - smoothstep(0.1 + aa, 0.42, w));
    float fan = smoothstep(0.18, 0.6, down);
    float fade = exp(-r * mix(2.6, 1.35, uVibration)) * smoothstep(0.05, 0.16, r);
    vec3 tint = mix(uCold, uHot, exp(-r * 2.4) * (0.4 + 0.6 * uVibration));
    col += tint * crest * fan * fade * uVibration * mix(1.0, 1.7, smoothstep(0.2, 0.7, r));
  }

  // Ends of the strip and its far edge melt into the studio.
  float ends = 1.0 - smoothstep(uLength * 0.62, uLength * 0.98, abs(vPos.x));
  float back = cut ? 1.0 : smoothstep(-uHalfWidth - 0.75, -uHalfWidth - 0.15, vPos.z);
  float bottom = cut ? 1.0 - smoothstep(uDepth * 0.72, uDepth * 0.99, depth) : 1.0;
  gl_FragColor = vec4(col, uOpacity * ends * back * bottom);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
