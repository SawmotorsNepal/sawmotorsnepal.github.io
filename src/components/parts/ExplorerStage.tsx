import { useEffect } from 'react';
import Experience from '../canvas/Experience';
import { ExplorerControls } from '../canvas/explorer/ExplorerControls';
import { explorer } from '../canvas/explorer/explorer';
import { setStageCovered, wake } from '../../lib/stage';
import { transient } from '../../store/useExperienceStore';
import { ALIAS, BODY, type Area } from '../../data/parts/areas';
import type { MachineKind } from '../../data/machines';
import type { Assembly } from '../../data/parts/catalogue';
import { useParts } from './partsState';

// Before the stage starts: the machine is merged by area, and stands in its pose of rest.
explorer.active = true;
transient.cf = 0.8;
transient.resetRequested = true;

/** "Cooling, air and exhaust" → "Cooling": where the labels stand in rows above and below the machine. */
const shortOf = (name: string) => name.split(/,| and /)[0];

/**
 * The machine in 3D, its areas named on it. Lives in its own chunk with three.js. `covered`: a
 * drawing lies over it; it stays loaded but draws nothing. `drawings`: the catalogue drawings of
 * the open area, pinned to the window beside the area itself, a tap away.
 */
export default function ExplorerStage({ kind, areas, covered, drawings }: { kind: MachineKind; areas: readonly Area[]; covered: boolean; drawings: readonly Assembly[] }) {
  const { area, apart, go, setApart } = useParts();
  // Read when the machine is merged, a few frames after the stage starts.
  explorer.alias = ALIAS[kind];
  explorer.fallback = BODY[kind];
  useEffect(() => {
    explorer.areas = areas.map((a) => a.id);
    explorer.pick = (picked) => useParts.getState().go({ area: picked as Area['id'] });
    return () => {
      explorer.pick = null;
    };
  }, [areas]);
  useEffect(() => {
    explorer.open = area;
    explorer.apart = apart;
    wake();
  }, [area, apart]);
  useEffect(() => {
    setStageCovered(covered);
    return () => setStageCovered(false);
  }, [covered]);
  return (
    <div className="explorer" inert={covered}>
      <div className="explorer__canvas">
        <Experience extra={<ExplorerControls />} />
      </div>
      {/* For pointer and touch: the list beside the machine holds the same areas for keyboards and screen readers. */}
      <div className="explorer__labels" aria-hidden="true">
        <svg className="explorer__leaders">
          {areas.map((a) => (
            <g
              key={a.id}
              ref={(el) => {
                if (el) explorer.leaders.set(a.id, el);
                else explorer.leaders.delete(a.id);
              }}
              className={area === a.id ? 'is-on' : undefined}
              data-hidden="true"
            >
              <path />
              <circle r={3} />
            </g>
          ))}
        </svg>
        {areas.map((a) => (
          <button
            key={a.id}
            type="button"
            ref={(el) => {
              if (el) explorer.labels.set(a.id, el);
              else explorer.labels.delete(a.id);
            }}
            className={`explorer__label ${area === a.id ? 'is-on' : ''}`}
            tabIndex={-1}
            data-hidden="true"
            onClick={() => go({ area: area === a.id ? null : a.id })}
          >
            <span className="explorer__long">{a.name}</span>
            <span className="explorer__short">{shortOf(a.name)}</span>
          </button>
        ))}
      </div>
      {area && drawings.length > 0 && (
        <div className="explorer__drawings" data-keep-clear>
          <p className="explorer__drawings-head">
            {drawings.length === 1 ? 'Its drawing' : `${drawings.length} drawings`}
          </p>
          <ul>
            {drawings.slice(0, 3).map((d) => (
              <li key={d.id}>
                <button type="button" className="explorer__drawing" onClick={() => go({ assembly: d.id })}>
                  <img src={`/parts/ng/${d.drawing}-s.webp`} alt="" width={160} height={110} decoding="async" />
                  <span>{d.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="explorer__tools">
        <label className="explorer__apart" data-keep-clear>
          <span>Take apart</span>
          <input type="range" min={0} max={100} value={Math.round(apart * 100)} onChange={(e) => setApart(Number(e.target.value) / 100)} />
        </label>
        {area ? (
          <button type="button" className="explorer__whole" data-keep-clear onClick={() => go({ area: null })}>
            Whole machine
          </button>
        ) : (
          <span className="explorer__hint" data-keep-clear>
            Drag to turn. Tap an area.
          </span>
        )}
      </div>
    </div>
  );
}
