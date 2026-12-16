import { useRef, type CSSProperties } from 'react';
import { fmt, getBoomVariant, getLoadChart, MACHINES, type CraneSpec } from '../../data/machines';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { dotted, tidy } from '../../lib/text';
import { useTicker } from './useTicker';

/** Boom variant selector + the published load chart with the live row highlighted. */
export function BoomVariantPanel() {
  const product = useExperienceStore((s) => s.activeProduct);
  const variantId = useExperienceStore((s) => s.boomVariantId);
  const setBoomVariant = useExperienceStore((s) => s.setBoomVariant);
  const m = MACHINES[product] as CraneSpec;
  const variant = getBoomVariant(m, variantId);
  const chart = getLoadChart(m, variant.loadChartId);
  const maxT = Math.max(...chart.points.map((p) => p.capacityT));
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const outside = useRef<HTMLDivElement>(null);
  const last = useRef('');

  useTicker(() => {
    const row = transient.telemetry.swlRow;
    const outsideChart = row === -1 && transient.cf >= 2 && transient.cf < 3;
    const key = `${chart.id}:${row}:${outsideChart}`;
    if (key === last.current) return;
    last.current = key;
    rows.current.forEach((el, i) => el?.classList.toggle('is-live', i === row));
    outside.current?.classList.toggle('is-shown', outsideChart);
  });

  return (
    <div className="extra">
      <div className="seg" role="radiogroup" aria-label="Boom configuration">
        {m.boom.variants.map((v) => (
          <button key={v.id} role="radio" aria-checked={v.id === variant.id} className={`seg__btn ${v.id === variant.id ? 'is-active' : ''}`} onClick={() => setBoomVariant(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      <p className="extra__note">
        {tidy(variant.description)}.{variant.heightNote && ` ${tidy(variant.heightNote)}.`}
      </p>
      <table className="chart chart--load">
        <caption>
          {chart.label}
          {chart.boomHeightM ? ` · ${chart.boomHeightM} m` : ''}
        </caption>
        <thead>
          <tr>
            <th>Radius</th>
            <th colSpan={2}>SWL</th>
          </tr>
        </thead>
        <tbody>
          {chart.points.map((p, i) => (
            <tr key={`${chart.id}-${i}`} ref={(el) => void (rows.current[i] = el)}>
              <td>
                {p.reachM.toFixed(1)} m{p.flyJib && <small>fly jib</small>}
              </td>
              <td>{fmt.t(p.capacityT)}</td>
              <td className="chart__bar" aria-hidden="true">
                <i style={{ '--v': p.capacityT / maxT } as CSSProperties} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="chart__outside" ref={outside}>
        Radius beyond the published chart for this setup
      </div>
      <p className="extra__fine">{dotted(m.chartLimits.notes)}</p>
    </div>
  );
}
