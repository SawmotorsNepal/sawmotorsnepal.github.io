import { ENGINE_SCENES, stationsFor } from '../../data/engineScenes';
import { MACHINES } from '../../data/machines';
import { driveFor, tractorModel } from '../../data/tractors';
import { engineMarkers } from '../../lib/engineMarkers';
import { useExperienceStore } from '../../store/useExperienceStore';

/**
 * Numbered callouts on the running engine; the numbers match the list in the panel. All leader
 * lines come first, so a line never runs across the label of another part.
 */
export function EngineMarkers() {
  const product = useExperienceStore((s) => s.activeProduct);
  const tractor = tractorModel(useExperienceStore((s) => s.tractor));
  const drive = driveFor(tractor, useExperienceStore((s) => s.drive));
  const stations = ENGINE_SCENES.flatMap((scene) =>
    stationsFor(scene, MACHINES[product], tractor, drive).map((s, i, all) => ({ ...s, scene, i, key: `${scene}${i}of${all.length}` })),
  );
  return (
    <div className="markers" aria-hidden="true">
      {stations.map(({ key, scene, i }) => (
        <i key={`line-${key}`} className="marker__line" ref={(el) => void (engineMarkers.lines[scene][i] = el)} hidden />
      ))}
      {stations.map(({ key, scene, i, name, lead }) => (
        <div key={key} className="marker" data-lead={lead} ref={(el) => void (engineMarkers.nodes[scene][i] = el)} hidden>
          <span className="marker__tag">
            <b>{i + 1}</b>
            {name}
          </span>
        </div>
      ))}
    </div>
  );
}
