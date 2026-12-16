import type { CSSProperties } from 'react';
import { ENGINE_SCENES, stationsFor } from '../../data/engineScenes';
import { MACHINES } from '../../data/machines';
import { driveFor, tractorModel } from '../../data/tractors';
import { engineMarkers } from '../../lib/engineMarkers';
import { useExperienceStore } from '../../store/useExperienceStore';

/** Numbered callouts on the running engine; the numbers match the list in the panel. */
export function EngineMarkers() {
  const product = useExperienceStore((s) => s.activeProduct);
  const tractor = tractorModel(useExperienceStore((s) => s.tractor));
  const drive = driveFor(tractor, useExperienceStore((s) => s.drive));
  return (
    <div className="markers" aria-hidden="true">
      {ENGINE_SCENES.flatMap((scene) =>
        stationsFor(scene, MACHINES[product], tractor, drive).map((s, i, all) => (
          <div
            key={`${scene}${i}of${all.length}`}
            className={`marker ${s.lead < 0 ? 'marker--below' : ''}`}
            style={{ '--lead': `${Math.abs(s.lead)}px` } as CSSProperties}
            ref={(el) => void (engineMarkers.nodes[scene][i] = el)}
            hidden
          >
            <span className="marker__tag">
              <b>{i + 1}</b>
              {s.name}
            </span>
          </div>
        )),
      )}
    </div>
  );
}
