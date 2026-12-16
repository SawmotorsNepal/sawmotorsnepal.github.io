import { memo, useEffect, useRef, useState } from 'react';
import { BRAND } from '../../data/machines';
import { buildDotGrid, EXPORT_HUB, EXPORT_REGIONS, MAP_BOUNDS, NETWORK, type DotRegion } from '../../data/worldRegions';
import { useExperienceStore, type RegionId } from '../../store/useExperienceStore';

const W = 1000;
const H = Math.round((W * (MAP_BOUNDS.latMax - MAP_BOUNDS.latMin)) / 360);
const px = (lon: number) => ((lon + 180) / 360) * W;
const py = (lat: number) => ((MAP_BOUNDS.latMax - lat) / (MAP_BOUNDS.latMax - MAP_BOUNDS.latMin)) * H;

const HUB = { x: px(EXPORT_HUB.lonLat[0]), y: py(EXPORT_HUB.lonLat[1]) };

const arc = (lon: number, lat: number) => {
  const x = px(lon);
  const y = py(lat);
  const mx = (HUB.x + x) / 2;
  const my = (HUB.y + y) / 2 - Math.hypot(x - HUB.x, y - HUB.y) * 0.32;
  return `M${HUB.x} ${HUB.y} Q${mx} ${my} ${x} ${y}`;
};

/** Regions without a country in the published network keep one route to their centre. */
const OPEN_REGIONS = EXPORT_REGIONS.filter((r) => !NETWORK.some((c) => c.region === r.id));
const ROUTES = [...NETWORK.map((c) => ({ id: c.name, region: c.region, at: c.at })), ...OPEN_REGIONS.map((r) => ({ id: r.id, region: r.id, at: r.anchor }))];

type DotPaths = Record<DotRegion, string>;

function buildPaths(): DotPaths {
  const paths: DotPaths = { asia: '', africa: '', cis: '', latam: '', mideast: '', other: '' };
  for (const d of buildDotGrid()) paths[d.region] += `M${px(d.lon).toFixed(1)} ${py(d.lat).toFixed(1)}h0`;
  return paths;
}

/**
 * The map sits at the very end of the page, so it must not cost anything at load:
 * its dots are computed shortly before it scrolls into view, and its looping
 * animations only run while it is visible.
 */
function useMapVisibility() {
  const ref = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<DotPaths | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        setPaths(buildPaths());
      },
      { rootMargin: '250% 0px' },
    );
    const inView = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    near.observe(el);
    inView.observe(el);
    return () => {
      near.disconnect();
      inView.disconnect();
    };
  }, []);

  return { ref, paths, visible };
}

/**
 * Interactive dot-matrix export map. Each region is ONE <path> of zero-length
 * round-capped segments (one draw per region instead of ~2,000 <circle>s). Routes run
 * to the countries of the published network. The animated arcs and pins are a separate
 * layer, so their frames never repaint the dots.
 */
export const ExportMap = memo(function ExportMap() {
  const selected = useExperienceStore((s) => s.selectedRegion);
  const setSelected = useExperienceStore((s) => s.setSelectedRegion);
  const { ref, paths, visible } = useMapVisibility();

  const toggle = (id: RegionId) => setSelected(selected === id ? null : id);
  const state = (region: RegionId | null) => (!selected ? '' : region === selected ? 'is-selected' : 'is-dim');

  return (
    <div className={`map ${visible ? 'is-visible' : ''}`} ref={ref}>
      <div className="map__stage">
        <svg className="map__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`World map highlighting ${BRAND.name} export regions`}>
          {paths && (
            <>
              <path d={paths.other} className="map__dots map__dots--other" />
              {EXPORT_REGIONS.map((r) => (
                <path
                  key={r.id}
                  d={paths[r.id]}
                  className={`map__dots map__dots--export ${selected === r.id ? 'is-selected' : ''} ${selected && selected !== r.id ? 'is-dim' : ''}`}
                  onClick={() => toggle(r.id)}
                />
              ))}
            </>
          )}
        </svg>
        <svg className="map__svg map__svg--live" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {ROUTES.map((r) => (
            <path key={`arc-${r.id}`} d={arc(r.at[0], r.at[1])} className={`map__arc ${state(r.region)}`} pathLength={1} />
          ))}
          {ROUTES.map((r) => (
            <g key={`pin-${r.id}`} transform={`translate(${px(r.at[0])} ${py(r.at[1])})`} className={`map__pin ${state(r.region)}`}>
              <circle r="9" className="map__pulse" />
              <circle r="4" />
            </g>
          ))}
          {NETWORK.map((c) => (
            <text key={`name-${c.name}`} transform={`translate(${px(c.at[0])} ${py(c.at[1])})`} x={c.label[0]} y={c.label[1]} textAnchor={c.label[2]} className={`map__name ${state(c.region)}`}>
              {c.name}
            </text>
          ))}
          <g transform={`translate(${HUB.x} ${HUB.y})`} className="map__hub">
            <circle r="6" />
            <circle r="13" className="map__pulse" />
          </g>
        </svg>
      </div>
      <div className="map__regions" role="group" aria-label="Export regions">
        {EXPORT_REGIONS.map((r) => (
          <button key={r.id} className={`region t-display ${selected === r.id ? 'is-active' : ''}`} aria-pressed={selected === r.id} onClick={() => toggle(r.id)}>
            {r.name}
          </button>
        ))}
      </div>
      <div className="map__network">
        <h4 className="map__network-title">Network</h4>
        <ul className="map__countries">
          {NETWORK.map((c) => (
            <li key={c.name} className={state(c.region)}>
              {c.name}
            </li>
          ))}
        </ul>
      </div>
      <p className="map__note">
        Routes start at the {EXPORT_HUB.label}.
      </p>
    </div>
  );
});
