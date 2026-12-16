// Studio backdrop — one triangle that covers the screen, behind everything.
varying vec2 vScreen;

void main() {
  vScreen = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
