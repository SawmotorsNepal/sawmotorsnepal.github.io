import { SCENE_ORDER, SCENES, type Scene } from '../../data/engineScenes';
import { scrollToCf } from '../scroll/ScrollController';

/** The four scenes of Chapter 2. A tab scrolls the story there, so both ways agree. */
export function SceneTabs({ active }: { active: Scene }) {
  return (
    <nav className="scene-tabs" aria-label="Scenes in Chapter 2">
      {SCENE_ORDER.map((id) => {
        const [from, to] = SCENES[id].window;
        return (
          <button
            key={id}
            className={id === active ? 'is-active' : ''}
            aria-current={id === active ? 'true' : undefined}
            onClick={() => scrollToCf(id === 'hydraulics' ? from + 0.03 : from + (to - from) * 0.45)}
          >
            {SCENES[id].label}
          </button>
        );
      })}
    </nav>
  );
}
