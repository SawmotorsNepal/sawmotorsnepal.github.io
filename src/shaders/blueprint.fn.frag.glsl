// Blueprint / X-ray scan: turns a lit (or cheaply shaded) colour into the hologram.
vec4 blueprint(vec4 lit, vec3 n, vec3 v) {
  float scanX = mix(uBpScanMin - 0.6, uBpScanMax + 0.6, uBpReveal);
  float solid = 1.0 - smoothstep(scanX - 0.04, scanX + 0.04, vBpWorld.x);
  // Once the reveal completes, EVERYTHING is solid — including parts that move
  // beyond the scan range later (extended boom, fly jib, hook attachments).
  solid = max(solid, step(0.999, uBpReveal));
  solid *= 1.0 - uBpXray;

  vec3 bpN = normalize(n);
  vec3 bpV = normalize(v);
  float fres = pow(1.0 - clamp(abs(dot(bpN, bpV)), 0.0, 1.0), 2.0);

  // World-space wire grid (3 lines / metre on every axis).
  vec3 q = vBpWorld * 3.0;
  vec3 g = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec3(1e-4));
  float grid = 1.0 - clamp(min(min(g.x, g.y), g.z), 0.0, 1.0);
  float scanLines = 0.5 + 0.5 * sin(vBpWorld.y * 60.0 + uBpTime * 3.0);

  vec3 bp = uBpBase + uBpColor * (0.12 + fres * 1.1 + grid * 0.45 + scanLines * 0.04);

  // Bright band riding on the scan front while the reveal is in progress.
  float scanning = step(0.001, uBpReveal) * (1.0 - step(0.999, uBpReveal));
  float band = exp(-pow((vBpWorld.x - scanX) * 5.0, 2.0)) * scanning;

  vec3 outCol = mix(bp, lit.rgb, solid);
  outCol += uBpColor * band * 2.5;

  // Engine-bay cutaway: a front sweeps along the hood and leaves only its wire grid,
  // so the running engine behind it can be seen.
  if (uCut > 0.001) {
    float halfW = vBpWorld.y < uCutWaist.x ? uCutWaist.y : 1e3;
    bool inBay = all(greaterThan(vBpWorld, uCutMin)) && all(lessThan(vBpWorld, uCutMax)) && abs(vBpWorld.z) < halfW;
    if (inBay) {
      float d = vBpWorld.x - mix(uCutMin.x - 0.3, uCutMax.x + 0.3, uCut);
      if (d < 0.0) {
        // Ignore the axis a panel faces: on that axis the grid would fill it solid.
        vec3 face = abs(normalize(cross(dFdx(vBpWorld), dFdy(vBpWorld))));
        vec3 c = g + step(vec3(0.8), face) * 8.0;
        float cage = 1.0 - clamp(min(min(c.x, c.y), c.z), 0.0, 1.0);
        if (cage < 0.3) discard;
        outCol = uBpColor * 0.34 * cage;
      }
      outCol += uBpColor * exp(-abs(d) * 16.0) * 1.6;
    }
  }
  return vec4(outCol, mix(max(lit.a, clamp(0.2 + fres, 0.0, 1.0)), lit.a, solid));
}
