// Hologram only: what the landing screen and the start of Chapter 1 show, without any of the
// lighting code. It compiles in a fraction of the time of the painted materials, so the
// machine is on screen early; they take over, unnoticed, as soon as they are ready.
uniform vec4 uSurfA[MAX_SURFACES];
varying vec4 vSurfA;
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  vec3 transformed = pivotPoint(position);
  vNormal = normalize(normalMatrix * pivotDirection(normal));
  vSurfA = uSurfA[int(aPart.y + 0.5)];
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vViewPosition = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  BLUEPRINT_VERTEX
}
