import { ENGINE_SCENES, type EngineScene } from '../data/engineScenes';

type Point = [number, number, number];
const perScene = <T>(make: () => T) => Object.fromEntries(ENGINE_SCENES.map((s) => [s, make()])) as Record<EngineScene, T>;

/**
 * Numbered stations in the engine bay. The 3D rig supplies their positions, the chapter
 * panel lists them, and <MarkerProjector> pins the numbers onto the machine.
 */
export const engineMarkers = {
  /** World positions on the current machine; null until a rig sets them. */
  world: null as Record<EngineScene, Point[]> | null,
  /** DOM nodes, written once per drawn frame: the part with its label, and the line between them. */
  nodes: perScene(() => [] as (HTMLElement | null)[]),
  lines: perScene(() => [] as (HTMLElement | null)[]),
};
