// Working envelope / reach-arc projection — fragment stage.
//
// Draws, in the boom's vertical plane:
//   • the annular sector swept by the boom tip (radius uRMin..uRMax, angle uAMin..uAMax)
//     revealed by an angular sweep (uReveal)
//   • a polar grid (1 m rings, 10° spokes) inside the sector
//   • the live boom line + arc + tip marker (uACur, uRCur, uTip)
//   • vertical reference lines (load-chart radii / reach marks) and horizontal
//     reference lines (tip height, dig depth, load-over height)
// Everything is anti-aliased with screen-space derivatives (fwidth).

uniform vec2 uOrigin;
uniform vec2 uSize;
uniform vec2 uPivot;
uniform float uRMin;
uniform float uRMax;
uniform float uAMin;
uniform float uAMax;
uniform float uRCur;
uniform float uACur;
uniform vec2 uTip;
uniform float uReveal;
uniform float uOpacity;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform vec3 uWarn;
uniform float uVLines[10];
uniform int uVLineCount;
uniform int uVLineActive;
uniform float uHLines[4];
uniform int uHLineCount;

varying vec2 vUv;

const float PI = 3.14159265;

float aaLine(float d, float w) {
  float fw = max(fwidth(d), 1e-4);
  return 1.0 - smoothstep(w, w + fw * 1.5, abs(d));
}

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  vec2 p = uOrigin + vUv * uSize;
  vec2 d = p - uPivot;
  float r = length(d);
  float a = atan(d.y, d.x);

  float sweepA = mix(uAMin, uAMax, uReveal);
  float inA = step(uAMin, a) * step(a, sweepA);
  float inR = smoothstep(uRMin - 0.03, uRMin, r) * (1.0 - smoothstep(uRMax, uRMax + 0.03, r));
  float sector = inA * inR;

  // Sector fill: soft radial gradient + slow outward-travelling bands.
  float bands = 0.5 + 0.5 * sin((r - uTime * 1.6) * 6.2832 * 0.5);
  float radial = smoothstep(uRMin, uRMax, r);
  float fill = sector * (0.05 + 0.05 * bands + 0.05 * radial);

  // Polar grid.
  float ring = aaLine(fract(r + 0.5) - 0.5, 0.006);
  float spokeStep = PI / 18.0;
  float spokeD = (fract(a / spokeStep + 0.5) - 0.5) * spokeStep * r;
  float spoke = aaLine(spokeD, 0.006);
  float grid = sector * max(ring, spoke) * 0.35;

  // Envelope outline (arcs at Rmin / Rmax, radials at Amin / sweep front).
  float inAO = step(uAMin - 0.002, a) * step(a, sweepA + 0.002);
  float inRO = step(uRMin - 0.05, r) * step(r, uRMax + 0.05);
  float outline = 0.0;
  outline += aaLine(r - uRMax, 0.02) * inAO;
  outline += aaLine(r - uRMin, 0.015) * inAO * 0.6;
  vec2 dirMin = vec2(cos(uAMin), sin(uAMin));
  vec2 dirSweep = vec2(cos(sweepA), sin(sweepA));
  outline += aaLine(segDist(p, uPivot + dirMin * uRMin, uPivot + dirMin * uRMax), 0.015) * inRO;
  outline += aaLine(segDist(p, uPivot + dirSweep * uRMin, uPivot + dirSweep * uRMax), 0.02) * inRO;

  // Live boom: radial line, dashed arc at current radius, glowing tip.
  vec2 dirCur = vec2(cos(uACur), sin(uACur));
  float boomLine = aaLine(segDist(p, uPivot, uPivot + dirCur * uRCur), 0.025);
  float dash = step(0.45, fract(a * r * 2.0));
  float arcCur = aaLine(r - uRCur, 0.012) * inA * dash;
  float tipD = length(p - uTip);
  float tipGlow = exp(-tipD * tipD * 18.0) + aaLine(tipD - 0.32 - 0.06 * sin(uTime * 4.0), 0.02);

  // Reference lines.
  float vlines = 0.0;
  float vActive = 0.0;
  float dashV = step(0.5, fract(p.y * 2.5));
  for (int i = 0; i < 10; i++) {
    if (i >= uVLineCount) break;
    float l = aaLine(p.x - uVLines[i], 0.012) * dashV * step(0.0, p.y) * (1.0 - smoothstep(uRMax * 0.4, uRMax * 1.1, p.y));
    if (i == uVLineActive) vActive += l; else vlines += l;
  }
  float hlines = 0.0;
  float dashH = step(0.5, fract(p.x * 2.5));
  for (int i = 0; i < 4; i++) {
    if (i >= uHLineCount) break;
    hlines += aaLine(p.y - uHLines[i], 0.014) * dashH;
  }
  float ground = aaLine(p.y, 0.02) * 0.8;

  vec3 col = uColor * (fill + grid + outline * 0.9 + ground)
           + uAccent * (boomLine * 0.9 + arcCur * 0.6 + tipGlow + vlines * 0.45 + hlines * 0.7)
           + uWarn * vActive * 1.4;
  float alpha = clamp(fill + grid + outline + ground + boomLine + arcCur + tipGlow + vlines * 0.6 + hlines * 0.8 + vActive, 0.0, 1.0);

  // Edge vignette so the plane never shows a hard rectangle.
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), vUv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - vUv);
  alpha *= e.x * e.y * uOpacity;

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
