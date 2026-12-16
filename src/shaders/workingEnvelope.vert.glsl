// Working envelope — vertex stage. The plane's UVs map 1:1 onto the machine's
// working plane (metres) through uOrigin / uSize in the fragment stage.

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
