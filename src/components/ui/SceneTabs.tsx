import { SCENE_ORDER, SCENES, type Scene } from '../../data/engineScenes';
import { scrollToScene } from '../scroll/ScrollController';

/** The four scenes of Chapter 2. A tab scrolls the story there, so both ways agree. */
export function SceneTabs({ active }: { active: Scene }) {
  return (
    <nav className="scene-tabs" aria-label="Scenes in Chapter 2">
      {SCENE_ORDER.map((id) => (
        <button key={id} className={id === active ? 'is-active' : ''} aria-current={id === active ? 'true' : undefined} onClick={() => scrollToScene(id)}>
          {SCENES[id].label}
        </button>
      ))}
    </nav>
  );
}
