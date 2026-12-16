// Pivot palette — vertex declarations shared by every machine material.
//
// The whole machine is merged into one mesh per material. Each vertex knows which
// moving joint it belongs to, and the joint's world matrix is looked up here, so
// the rig articulates without one draw call per part.
//
//   aPart.x  joint index          aPart.y  surface index (palette materials)
//   aPart.z  hydraulic circuit
//
// Meshes without the attribute read (0,0,0,1): joint 0 is the rig root.
attribute vec4 aPart;
uniform vec4 uPivots[MAX_PIVOTS * 3];

vec3 pivotPoint(vec3 p) {
  int i = int(aPart.x + 0.5) * 3;
  vec4 h = vec4(p, 1.0);
  return vec3(dot(uPivots[i], h), dot(uPivots[i + 1], h), dot(uPivots[i + 2], h));
}

vec3 pivotDirection(vec3 d) {
  int i = int(aPart.x + 0.5) * 3;
  return vec3(dot(uPivots[i].xyz, d), dot(uPivots[i + 1].xyz, d), dot(uPivots[i + 2].xyz, d));
}
