import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { ENGINE_SCENES } from '../../../data/engineScenes';
import { engineMarkers } from '../../../lib/engineMarkers';
import { smoothstep } from '../../../lib/tracks';
import { engineDrive, globalUniforms } from '../../../shaders/uniforms';

const v = new Vector3();

/** Pins the numbered DOM markers of the current scene to the engine: one write per frame. */
export function MarkerProjector() {
  useFrame(({ camera, size }) => {
    const { world, nodes } = engineMarkers;
    const open = world ? smoothstep(0.7, 1, globalUniforms.uCut.value) : 0;
    if (open > 0.01) camera.updateMatrixWorld();
    for (const scene of ENGINE_SCENES) {
      const opacity = open * smoothstep(0.6, 1, engineDrive[scene]);
      nodes[scene].forEach((node, i) => {
        if (!node) return;
        const hidden = opacity < 0.01 || !world;
        if (node.hidden !== hidden) node.hidden = hidden;
        if (hidden) return;
        v.set(...world[scene][i]).project(camera);
        node.style.opacity = opacity.toFixed(2);
        const x = (v.x * 0.5 + 0.5) * size.width;
        // Labels grow to the right; near the right edge they grow to the left instead.
        node.classList.toggle('marker--left', x > size.width - 148);
        node.style.transform = `translate3d(${x.toFixed(1)}px, ${((0.5 - v.y * 0.5) * size.height).toFixed(1)}px, 0)`;
      });
    }
  });
  return null;
}
