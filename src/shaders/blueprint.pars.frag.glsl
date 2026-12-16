// Blueprint / X-ray scan — fragment declarations (injected after <common>).
uniform float uBpReveal;  // 0 = full blueprint hologram, 1 = fully painted machine
uniform float uBpXray;    // 0..1 x-ray override (Chapter 2 hydraulics)
uniform float uBpScanMin; // world-x extent the scan plane travels across
uniform float uBpScanMax;
uniform float uBpTime;
uniform vec3 uBpColor;
uniform vec3 uBpBase;
uniform float uCut;       // engine-bay cutaway, 0 closed … 1 open
uniform vec3 uCutMin;
uniform vec3 uCutMax;
uniform vec2 uCutWaist;   // (height, half width below that height)
varying vec3 vBpWorld;
