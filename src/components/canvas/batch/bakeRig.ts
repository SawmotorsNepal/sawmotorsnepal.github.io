import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  BackSide,
  Sphere,
  Vector3,
  type Material,
  type MeshBasicMaterial,
  type Object3D,
} from 'three';
import { applyDepthPatch } from '../../../shaders/materials';
import { MAX_PIVOTS, pivotUniform } from '../../../shaders/uniforms';
import { batchInfo, draftOf } from '../parts/MachineMaterials';

/**
 * Marks a group (or mesh) whose transform changes at runtime:
 * `<group ref={boom} userData={PIVOT}>`. Everything below it, down to the next
 * marked node, is rigid relative to it and gets merged.
 */
export const PIVOT = Object.freeze({ pivot: true });
/** A joint that casts no shadow (engine internals): moving it never redraws shadows. */
export const QUIET_PIVOT = Object.freeze({ pivot: true, quiet: true });

interface Pivot {
  node: Object3D;
  parent: number;
  /** Fixed transform from the parent joint to this node's parent. */
  offset: Matrix4;
  world: Matrix4;
}

interface Part {
  mesh: Mesh;
  pivot: number;
  matrix: Matrix4;
  surface: number;
  circuit: number;
}

/** A mesh whose material cannot be merged (reach envelope, cluster, imported .glb). */
interface Proxy {
  source: Mesh;
  mesh: Mesh;
  pivot: number;
  matrix: Matrix4;
}

/** Joint movement (m / rad) below which shadows are considered unchanged. */
const MOVE_EPSILON = 4e-4;

const IDENTITY = new Matrix4();
/** Draws merged geometry into the key light's shadow map (back faces, like three's default). */
export const keyDepthMaterial = applyDepthPatch(new MeshDepthMaterial({ side: BackSide }), 'key');

function collect(root: Object3D) {
  const pivots: Pivot[] = [{ node: root, parent: -1, offset: IDENTITY, world: new Matrix4() }];
  const groups = new Map<string, { target: Material; renderOrder: number; attributes: readonly string[]; shadows: boolean; parts: Part[] }>();
  const loose: { source: Mesh; pivot: number; matrix: Matrix4 }[] = [];

  const visit = (node: Object3D, pivot: number, toPivot: Matrix4) => {
    for (const child of node.children) {
      let p = pivot;
      let matrix = IDENTITY;
      if (child.userData.pivot) {
        p = pivots.push({ node: child, parent: pivot, offset: toPivot, world: new Matrix4() }) - 1;
        if (p >= MAX_PIVOTS) throw new Error('Too many moving joints — raise MAX_PIVOTS');
      } else {
        child.updateMatrix();
        matrix = new Matrix4().multiplyMatrices(toPivot, child.matrix);
      }

      const mesh = child as Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const material = mesh.material as Material;
        const info = Array.isArray(material) ? undefined : batchInfo(material);
        if (info) {
          const key = `${info.target.uuid}:${mesh.renderOrder}`;
          let g = groups.get(key);
          if (!g) groups.set(key, (g = { target: info.target, renderOrder: mesh.renderOrder, attributes: info.attributes, shadows: info.shadows, parts: [] }));
          g.parts.push({ mesh, pivot: p, matrix, surface: info.surface, circuit: info.circuit });
        } else {
          loose.push({ source: mesh, pivot: p, matrix });
        }
      }
      visit(child, p, matrix);
    }
  };
  visit(root, 0, IDENTITY);
  return { pivots, groups, loose };
}

/** Concatenate parts, baking each one's fixed offset from its joint into the vertices. */
function merge(parts: readonly Part[], attributes: readonly string[]): BufferGeometry {
  let vertices = 0;
  let indices = 0;
  for (const { mesh } of parts) {
    const count = mesh.geometry.attributes.position.count;
    vertices += count;
    indices += mesh.geometry.index ? mesh.geometry.index.count : count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const part = new Uint8Array(vertices * 4);
  const parts32 = new Uint32Array(part.buffer); // one write per vertex: pivot, surface, circuit
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const extra = attributes.map((name) => {
    const size = name === 'uv' ? 2 : 1;
    return { name, size, data: new Float32Array(vertices * size) };
  });

  let v = 0;
  let t = 0;
  for (const { mesh, pivot, matrix, surface, circuit } of parts) {
    const g = mesh.geometry;
    const P = g.attributes.position.array as Float32Array;
    const N = g.attributes.normal.array as Float32Array;
    const count = g.attributes.position.count;
    // This loop runs for a quarter of a million vertices while the page loads: the matrix
    // and the packed part number are read once, outside of it.
    const [a0, a1, a2, , b0, b1, b2, , c0, c1, c2, , d0, d1, d2] = matrix.elements;
    parts32.fill(pivot | (surface << 8) | (circuit << 16), v, v + count);
    for (let s = 0, d = v * 3; s < count * 3; s += 3, d += 3) {
      const x = P[s];
      const y = P[s + 1];
      const z = P[s + 2];
      position[d] = a0 * x + b0 * y + c0 * z + d0;
      position[d + 1] = a1 * x + b1 * y + c1 * z + d1;
      position[d + 2] = a2 * x + b2 * y + c2 * z + d2;
      // Fixed offsets are rotations with uniform scale, so the 3×3 part is enough.
      const nx = N[s];
      const ny = N[s + 1];
      const nz = N[s + 2];
      const ox = a0 * nx + b0 * ny + c0 * nz;
      const oy = a1 * nx + b1 * ny + c1 * nz;
      const oz = a2 * nx + b2 * ny + c2 * nz;
      const l = 1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) || 1);
      normal[d] = ox * l;
      normal[d + 1] = oy * l;
      normal[d + 2] = oz * l;
    }
    for (const { name, size, data } of extra) {
      const a = g.attributes[name];
      if (a) data.set((a.array as Float32Array).subarray(0, count * size), v * size);
    }
    if (g.index) {
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) index[t++] = v + I[i];
    } else {
      for (let i = 0; i < count; i++) index[t++] = v + i;
    }
    v += count;
  }

  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(position, 3));
  out.setAttribute('normal', new BufferAttribute(normal, 3));
  out.setAttribute('aPart', new BufferAttribute(part, 4));
  for (const { name, size, data } of extra) out.setAttribute(name, new BufferAttribute(data, size));
  out.setIndex(new BufferAttribute(index, 1));
  return out;
}

export interface BakedRig {
  /** Merged meshes + proxies; this is what the scene renders. */
  readonly object: Group;
  /** Merged opaque geometry, re-used by the contact-shadow pass. */
  readonly casters: readonly BufferGeometry[];
  /** Push joint transforms to the GPU palette. Returns true when shadows need a redraw. */
  sync(): boolean;
  /** Hologram-only materials while the painted ones are still compiling. */
  draft(on: boolean): void;
  dispose(): void;
}

/**
 * Turn a rig made of hundreds of small meshes into one mesh per material.
 *
 * The rig stays a normal, readable hierarchy that animation code drives; it is just
 * never rendered itself. Each frame `sync()` walks only the joints (30–41 nodes)
 * and uploads their matrices; the vertex shader moves the vertices.
 */
export function bakeRig(root: Object3D): BakedRig {
  const { pivots, groups, loose } = collect(root);
  const object = new Group();
  object.name = 'baked-rig';
  object.matrixAutoUpdate = false;
  const casters: BufferGeometry[] = [];
  const batches: { mesh: Mesh; target: Material }[] = [];

  for (const { target, renderOrder, attributes, shadows, parts } of groups.values()) {
    const geometry = merge(parts, attributes);
    const mesh = new Mesh(geometry, target);
    mesh.name = `batch:${target.name}`;
    mesh.renderOrder = renderOrder;
    mesh.matrixAutoUpdate = false;
    // Vertices are placed in the shader, so CPU-side bounds would be wrong.
    mesh.frustumCulled = false;
    const solid = shadows && !target.transparent;
    mesh.castShadow = solid;
    mesh.receiveShadow = solid;
    if (solid) {
      mesh.customDepthMaterial = keyDepthMaterial;
      casters.push(geometry);
      // The renderer sorts by this sphere. Order does not matter between solid parts, so
      // spare it the walk through all vertices.
      geometry.boundingSphere = new Sphere(new Vector3(0, 1.2, 0), 12);
    }
    batches.push({ mesh, target });
    object.add(mesh);
  }

  const proxies: Proxy[] = loose.map(({ source, pivot, matrix }) => {
    const mesh = new Mesh(source.geometry, source.material);
    mesh.renderOrder = source.renderOrder;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    const material = source.material as Material;
    // Unlit displays and transparent overlays neither cast nor receive shadows.
    const solid = !Array.isArray(material) && !material.transparent && !(material as MeshBasicMaterial).isMeshBasicMaterial;
    mesh.castShadow = solid;
    mesh.receiveShadow = solid;
    object.add(mesh);
    return { source, mesh, pivot, matrix };
  });

  const rows = pivotUniform.value;
  const drawn = new Float32Array(pivots.length * 12).fill(Number.NaN);
  const quiet = pivots.map(({ node }) => !!node.userData.quiet);

  return {
    object,
    casters,
    sync() {
      for (let i = 0; i < pivots.length; i++) {
        const { node, parent, offset, world } = pivots[i];
        node.updateMatrix();
        if (parent < 0) world.copy(node.matrix);
        else world.multiplyMatrices(pivots[parent].world, offset).multiply(node.matrix);
        const e = world.elements;
        const o = i * 12;
        for (let r = 0; r < 3; r++) {
          rows[o + r * 4] = e[r];
          rows[o + r * 4 + 1] = e[r + 4];
          rows[o + r * 4 + 2] = e[r + 8];
          rows[o + r * 4 + 3] = e[r + 12];
        }
      }
      for (const { source, mesh, pivot, matrix } of proxies) {
        mesh.visible = source.visible;
        mesh.matrix.multiplyMatrices(pivots[pivot].world, matrix);
        mesh.matrixWorldNeedsUpdate = true;
      }
      let moved = false;
      for (let i = 0; i < drawn.length; i++) {
        if (quiet[(i / 12) | 0]) continue;
        // Negated so the initial NaNs count as movement.
        if (!(Math.abs(rows[i] - drawn[i]) < MOVE_EPSILON)) {
          moved = true;
          break;
        }
      }
      if (moved) drawn.set(rows.subarray(0, drawn.length));
      return moved;
    },
    draft(on) {
      for (const { mesh, target } of batches) mesh.material = on ? draftOf(target) : target;
    },
    dispose() {
      object.removeFromParent();
      for (const child of object.children) {
        if (child.name.startsWith('batch:')) (child as Mesh).geometry.dispose();
      }
    },
  };
}
