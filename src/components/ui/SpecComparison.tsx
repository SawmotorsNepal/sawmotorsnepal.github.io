import { useMemo, useState } from 'react';
import { cell, COMPARE_ROWS, GROUP_NOTES, NA, OVERVIEW } from '../../data/comparison';
import { ALL_FORMA, fmt, FORMA_ORDER, MACHINES, productOfForma, type FormaId } from '../../data/machines';
import { formaRoute } from '../../data/routes';
import { thumbOf } from '../../data/thumbs';
import { sameFigure } from '../../data/tractorComparison';
import { follow, go } from '../../lib/navigate';
import { countWord, tidy } from '../../lib/text';
import { useExperienceStore, useStageSpec } from '../../store/useExperienceStore';
import { Segmented } from './AttachmentToggles';
import { CompareTable } from './CompareTable';

type Filter = 'all' | FormaId;
const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: `All ${countWord(ALL_FORMA.length)}` }, ...FORMA_ORDER.map((id) => ({ id, label: MACHINES[id].type }))];

/** The FORMA machines: every figure of one category side by side, or all of them with a line each. */
export function SpecComparison() {
  const product = useExperienceStore((s) => s.activeProduct);
  const active = useStageSpec();
  const [filter, setFilter] = useState<Filter>(product as FormaId);
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const machines = useMemo(() => ALL_FORMA.filter((m) => filter === 'all' || productOfForma(m) === filter), [filter]);
  // A figure that none of the chosen machines has does not get a row.
  const known = useMemo(() => COMPARE_ROWS.map((row) => ({ group: row.group, label: row.label, cells: machines.map((m) => cell(row, m)) })).filter((l) => l.cells.some((c) => c !== NA)), [machines]);
  const compares = machines.length > 1 && filter !== 'all';
  const lines = onlyDifferences && compares ? known.filter((l) => l.cells.some((c) => !sameFigure(c, l.cells[0]))) : known;

  return (
    <div className="range">
      <div className="range__filters">
        <Segmented label="Category" value={filter} options={FILTERS} onChange={setFilter} />
      </div>
      {compares && (
        <button className={`toggle range__toggle ${onlyDifferences ? 'is-on' : ''}`} role="switch" aria-checked={onlyDifferences} onClick={() => setOnlyDifferences(!onlyDifferences)}>
          <span className="toggle__knob" aria-hidden="true" />
          <span className="toggle__label">Differences only</span>
          <span className="toggle__note">
            {lines.length} of {known.length} rows
          </span>
        </button>
      )}
      {filter === 'all' ? (
        <Overview active={active.id} />
      ) : (
        <CompareTable
          notes={GROUP_NOTES}
          columns={machines.map((m) => ({ id: m.id, name: fmt.name(m.model), short: m.short, title: m.type, active: active.id === m.id, onExplore: () => go(formaRoute(m)) }))}
          lines={lines}
        />
      )}
    </div>
  );
}

/** One line per machine, with its picture; a click opens it at Chapter 1. */
function Overview({ active }: { active: string }) {
  return (
    <table className="overview">
      <thead>
        <tr>
          <th scope="col">Machine</th>
          {OVERVIEW.map((c) => (
            <th key={c.label} scope="col">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ALL_FORMA.map((m) => (
          <tr key={m.id} className={m.id === active ? 'is-active' : undefined}>
            <th scope="row">
              <a className="overview__name" {...follow(formaRoute(m))}>
                <img src={thumbOf(formaRoute(m))} alt="" width={132} height={88} loading="lazy" decoding="async" />
                <span>
                  <b className="t-display">{fmt.name(m.model)}</b>
                  <small>{m.type}</small>
                </span>
              </a>
            </th>
            {OVERVIEW.map((c) => (
              <td key={c.label}>{tidy(c.value(m))}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
