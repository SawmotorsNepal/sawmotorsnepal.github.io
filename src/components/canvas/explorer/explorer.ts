import { Box3, BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Vector3, type Material, type Object3D } from 'three';
import { createDraftMaterial } from '../../../shaders/materials';
import { pivotUniform } from '../../../shaders/uniforms';
import { stage } from '../../../lib/stage';
import { keyDepthMaterial, type BakedRig } from '../batch/bakeRig';
import { batchInfo, draftOf, useMats } from '../parts/MachineMaterials';

/**
 * The spare parts pages show the machine standing still and taken apart by areas. Instead of
 * merging by material alone (bakeRig), the rig is merged by area and material, once, in its
 * pose of rest: every area becomes a group that can move away from the others and turn to
 * blue glass.
 *
 * A rig names its areas with `userData={{ piece: 'engine' }}` on a group; everything below
 * belongs to it, down to the next named group. "engine:head" is a piece of the area "engine".
 * Unnamed parts belong to the area of the machine's body.
 */
export const explorer = {
  /** Set by the parts page before the stage starts. */
  active: false,
  /** Area for parts that no group names, and other names of areas on this machine (parts/areas.ts). */
  fallback: 'body',
  alias: {} as Readonly<Partial<Record<string, string>>>,
  pieces: [] as Piece[],
  /** Pull every piece away from the middle, 0 … 1 (the slider), and the area that is open. */
  apart: 0,
  open: null as string | null,
  /** Areas the page lists; others are drawn but cannot be chosen. */
  areas: [] as string[],
  /** Called when the machine is merged: `first` the first time, not after a change of the rig. */
  onReady: null as ((first: boolean) => void) | null,
  /** Labels of the areas, placed over the canvas by the controls, and their lines to the machine. */
  labels: new Map<string, HTMLElement>(),
  leaders: new Map<string, SVGGElement>(),
  /** An area tapped on the machine. */
  pick: null as ((area: string) => void) | null,
};

export interface Piece {
  id: string;
  area: string;
  group: Group;
  meshes: { mesh: Mesh; target: Material }[];
  centre: Vector3;
  /** Its extent at rest, in the rig's space. */
  box: Box3;
  size: number;
  /** Current offset and glass, eased towards their goals by the controls. */
  offset: Vector3;
  glass: number;
}

/** Hologram for the areas that are not open: its own reveal, so the painted ones stay painted. */
let glassMaterial: Material | null = null;
const glass = () => {
  if (!glassMaterial) {
    // Faint, so that the open area is what one sees; the outline of the machine stays.
    const m = createDraftMaterial(0.14);
    m.uniforms = { ...m.uniforms, uBpReveal: { value: 0 }, uBpXray: { value: 0 }, uCut: { value: 0 } };
    m.name = 'explorer-glass';
    glassMaterial = m;
  }
  return glassMaterial;
};

/**
 * Turns a piece to glass or back. Back means its hologram while the stage is still compiling the
 * painted shaders (canvas/Stage.tsx): a painted material drawn before that compiles on the spot,
 * which froze the spare parts pages for up to 7 s on a first visit.
 */
export function setGlass(piece: Piece, on: boolean): void {
  for (const { mesh, target } of piece.meshes) mesh.material = on ? glass() : stage.painted ? target : draftOf(target);
}

const IDENTITY = new Matrix4();

/** One merged mesh per material of a piece; positions in the rig's space. */
function mergeAll(parts: { mesh: Mesh; matrix: Matrix4; surface: number; circuit: number }[], attributes: readonly string[]): BufferGeometry {
  let vertices = 0;
  let indices = 0;
  for (const { mesh } of parts) {
    const n = mesh.geometry.attributes.position.count;
    vertices += n;
    indices += mesh.geometry.index ? mesh.geometry.index.count : n;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const part = new Uint8Array(vertices * 4);
  const parts32 = new Uint32Array(part.buffer);
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const extra = attributes.map((name) => ({ name, size: name === 'uv' ? 2 : 1, data: new Float32Array(vertices * (name === 'uv' ? 2 : 1)) }));
  const p = new Vector3();
  const n = new Vector3();
  let v = 0;
  let t = 0;
  for (const { mesh, matrix, surface, circuit } of parts) {
    const g = mesh.geometry;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const count = P.count;
    parts32.fill(0 | (surface << 8) | (circuit << 16), v, v + count);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(matrix);
      position.set([p.x, p.y, p.z], (v + i) * 3);
      n.fromBufferAttribute(N, i).transformDirection(matrix);
      normal.set([n.x, n.y, n.z], (v + i) * 3);
    }
    for (const { name, size, data } of extra) {
      const a = g.attributes[name];
      if (a) data.set((a.array as Float32Array).subarray(0, count * size), v * size);
    }
    if (g.index) {
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) index[t++] = v + I[i];
    } else for (let i = 0; i < count; i++) index[t++] = v + i;
    v += count;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(position, 3));
  out.setAttribute('normal', new BufferAttribute(normal, 3));
  out.setAttribute('aPart', new BufferAttribute(part, 4));
  for (const { name, size, data } of extra) out.setAttribute(name, new BufferAttribute(data, size));
  out.setIndex(new BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}

/**
 * Merges the rig by piece and material. The rig must stand in its pose: the joints' transforms
 * are taken as they are now and become part of the geometry.
 */
export function bakePieces(root: Object3D): BakedRig {
  const mats = useMats();
  const standard = batchInfo(mats.graphite)!.target;
  const engine = batchInfo(mats.engineIron)!.target;
  const skip = new Set<Material>([batchInfo(mats.flow.jacket)!.target, batchInfo(mats.glow.block)!.target]);
  root.updateWorldMatrix(true, true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();

  type Bucket = { target: Material; renderOrder: number; attributes: readonly string[]; shadows: boolean; parts: { mesh: Mesh; matrix: Matrix4; surface: number; circuit: number }[] };
  const buckets = new Map<string, Map<string, Bucket>>();
  const loose = new Map<string, { mesh: Mesh; matrix: Matrix4 }[]>();
  const visit = (node: Object3D, piece: string) => {
    for (const child of node.children) {
      if (!child.visible) continue;
      const own = (child.userData.piece as string | undefined) ?? piece;
      if (own === 'none') continue;
      const mesh = child as Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const matrix = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
        const material = mesh.material as Material;
        const info = Array.isArray(material) ? undefined : batchInfo(material);
        if (info) {
          if (skip.has(info.target)) continue;
          // Inside the engine bay the parts get the ordinary paint: here the bay is open for good.
          const target = info.target === engine ? standard : info.target;
          const key = `${target.uuid}:${mesh.renderOrder}`;
          const byPiece = buckets.get(own) ?? new Map<string, Bucket>();
          buckets.set(own, byPiece);
          let b = byPiece.get(key);
          if (!b) byPiece.set(key, (b = { target, renderOrder: mesh.renderOrder, attributes: info.attributes, shadows: info.shadows, parts: [] }));
          b.parts.push({ mesh, matrix, surface: info.surface, circuit: info.circuit });
        } else {
          const list = loose.get(own) ?? [];
          list.push({ mesh, matrix });
          loose.set(own, list);
        }
      }
      visit(child, own);
    }
  };
  visit(root, explorer.fallback);

  const object = new Group();
  object.name = 'explorer-rig';
  const pieces: Piece[] = [];
  const ids = new Set([...buckets.keys(), ...loose.keys()]);
  for (const id of ids) {
    const named = id.split(':')[0];
    const area = explorer.alias[named] ?? named;
    const group = new Group();
    group.name = `piece:${id}`;
    const meshes: Piece['meshes'] = [];
    for (const b of buckets.get(id)?.values() ?? []) {
      const mesh = new Mesh(mergeAll(b.parts, b.attributes), b.target);
      mesh.renderOrder = b.renderOrder;
      mesh.frustumCulled = false;
      const solid = b.shadows && !b.target.transparent;
      mesh.castShadow = solid;
      mesh.receiveShadow = solid;
      if (solid) mesh.customDepthMaterial = keyDepthMaterial;
      mesh.userData.piece = id;
      mesh.userData.area = area;
      group.add(mesh);
      meshes.push({ mesh, target: b.target });
    }
    for (const { mesh: source, matrix } of loose.get(id) ?? []) {
      const mesh = new Mesh(source.geometry, source.material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrix);
      mesh.renderOrder = source.renderOrder;
      mesh.userData.piece = id;
      mesh.userData.area = area;
      group.add(mesh);
    }
    const box = new Box3().setFromObject(group);
    if (box.isEmpty()) continue;
    object.add(group);
    pieces.push({ id, area, group, meshes, centre: box.getCenter(new Vector3()), box, size: box.getSize(new Vector3()).length(), offset: new Vector3(), glass: 0 });
  }
  explorer.pieces = pieces;

  const rows = pivotUniform.value;
  let first = true;
  return {
    object,
    casters: [],
    sync() {
      // Every vertex is in place already: the first joint is the identity, the others unused.
      if (first) {
        const e = IDENTITY.elements;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rows[r * 4 + c] = e[r + c * 4];
      }
      const moved = first || explorer.pieces.some((p) => p.group.userData.moved);
      first = false;
      for (const p of explorer.pieces) p.group.userData.moved = false;
      return moved;
    },
    draft(on) {
      for (const p of pieces) for (const { mesh, target } of p.meshes) if (mesh.material !== glassMaterial) mesh.material = on ? draftOf(target) : target;
    },
    dispose() {
      object.removeFromParent();
      for (const p of pieces) for (const { mesh } of p.meshes) mesh.geometry.dispose();
      if (explorer.pieces === pieces) explorer.pieces = [];
    },
  };
}
