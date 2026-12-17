import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { ENGINE_SCENES } from '../../../data/engineScenes';
import { engineMarkers } from '../../../lib/engineMarkers';
import { free } from '../../../lib/freeArea';
import { clamp, smoothstep } from '../../../lib/tracks';
import { engineDrive, globalUniforms } from '../../../shaders/uniforms';

const v = new Vector3();

interface Label {
  /** The part, on the canvas. */
  x: number;
  y: number;
  /** The label: left edge, middle and size. */
  left: number;
  mid: number;
  w: number;
  h: number;
}

/** Size of a label. Read once per text and screen width: asking costs the browser a layout. */
const sizes = new WeakMap<HTMLElement, { key: string; w: number; h: number }>();
function sizeOf(tag: HTMLElement, width: number) {
  const key = `${width}${tag.textContent}`;
  let size = sizes.get(tag);
  if (size?.key !== key) {
    size = { key, w: tag.offsetWidth, h: tag.offsetHeight };
    if (size.w) sizes.set(tag, size);
  }
  return size;
}

/** Room between two labels, and between a label and the number's place above its part. */
const GAP = 5;
const BADGE = 12;

/** Labels stay inside the free area and move apart where they would cover each other. */
function settle(labels: Label[]) {
  const inside = (l: Label) => {
    l.mid = clamp(l.mid, free.y0 + l.h / 2, Math.max(free.y0 + l.h / 2, free.y1 - l.h / 2));
  };
  labels.forEach(inside);
  for (let step = 0; step < 8; step++) {
    let moved = false;
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i];
        const b = labels[j];
        if (a.left + a.w + GAP <= b.left || b.left + b.w + GAP <= a.left) continue;
        const missing = (a.h + b.h) / 2 + GAP - Math.abs(a.mid - b.mid);
        if (missing <= 0.1) continue;
        const up = a.mid === b.mid ? a.y < b.y : a.mid < b.mid;
        a.mid += (up ? -missing : missing) / 2;
        b.mid += (up ? missing : -missing) / 2;
        inside(a);
        inside(b);
        moved = true;
      }
    }
    if (!moved) return;
  }
}

/** Pins the numbered DOM markers of the current scene to the engine: one write per frame. */
export function MarkerProjector() {
  useFrame(({ camera, size }) => {
    const { world, nodes, lines } = engineMarkers;
    const open = world ? smoothstep(0.7, 1, globalUniforms.uCut.value) : 0;
    if (open > 0.01) camera.updateMatrixWorld();
    // Leader lines are written for a tall stage; a low one has no room for long ones.
    const reach = clamp((free.y1 - free.y0) / 560, 0.34, 1);
    for (const scene of ENGINE_SCENES) {
      const opacity = open * smoothstep(0.6, 1, engineDrive[scene]);
      const hidden = opacity < 0.01 || !world;
      const labels: Label[] = [];
      nodes[scene].forEach((node, i) => {
        const line = lines[scene][i];
        if (!node || !line) return;
        if (node.hidden !== hidden) node.hidden = line.hidden = hidden;
        if (hidden) return;
        const { w, h } = sizeOf(node.lastElementChild as HTMLElement, size.width);
        v.set(...world[scene][i]).project(camera);
        const x = (v.x * 0.5 + 0.5) * size.width;
        const y = (0.5 - v.y * 0.5) * size.height;
        const lead = Number(node.dataset.lead) * reach;
        labels[i] = { x, y, w, h, left: clamp(x - BADGE, free.x0, Math.max(free.x0, free.x1 - w)), mid: y - lead - Math.sign(lead) * (h / 2) };
      });
      if (hidden) continue;
      settle(labels.filter(Boolean));
      nodes[scene].forEach((node, i) => {
        const l = labels[i];
        const line = lines[scene][i];
        if (!node || !line || !l) return;
        node.style.opacity = line.style.opacity = opacity.toFixed(2);
        node.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0)`;
        (node.lastElementChild as HTMLElement).style.transform = `translate(${(l.left - l.x).toFixed(1)}px, ${(l.mid - l.h / 2 - l.y).toFixed(1)}px)`;
        // From the part to the near edge of its label
        const above = l.mid < l.y;
        const length = Math.max(0, Math.abs(l.mid - l.y) - l.h / 2 - 3);
        line.style.transform = `translate3d(${l.x.toFixed(1)}px, ${(l.y + (above ? -3 - length : 3)).toFixed(1)}px, 0) scaleY(${length.toFixed(1)})`;
      });
    }
  });
  return null;
}
