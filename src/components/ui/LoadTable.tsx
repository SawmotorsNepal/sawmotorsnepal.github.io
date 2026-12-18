import { useEffect, useRef } from 'react';
import { FETC, fmt, type LoadTable } from '../../data/machines';
import { dotted } from '../../lib/text';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { useTicker } from './useTicker';

/**
 * Load table by boom length. The cell that the crane on stage works in right now is lit, with
 * its radius and its length, and the table follows it where it scrolls by itself.
 */
export function LoadTableView({ table, notes = table.notes }: { table: LoadTable; notes?: readonly string[] }) {
  const root = useRef<HTMLTableElement>(null);
  const lit = useRef<{ key: string; nodes: Element[] }>({ key: '', nodes: [] });
  useEffect(() => {
    lit.current = { key: '', nodes: [] };
  }, [table]);

  useTicker(() => {
    const { swlRow, swlCol } = transient.telemetry;
    const key = `${swlRow}:${swlCol}`;
    const body = root.current;
    if (key === lit.current.key || !body) return;
    for (const node of lit.current.nodes) node.classList.remove('is-live');
    const nodes = [
      ...(swlCol >= 0 ? body.querySelectorAll(`[data-col="${swlCol}"]`) : []),
      ...(swlRow >= 0 ? body.querySelectorAll(`[data-row="${swlRow}"], [data-cell="${swlRow}:${swlCol}"]`) : []),
    ];
    for (const node of nodes) node.classList.add('is-live');
    lit.current = { key, nodes };
  });

  return (
    <>
      <table className="chart chart--matrix" ref={root}>
        <caption>
          {table.label}
          <small>
            Tonnes by boom length and radius from the {table.from}
          </small>
        </caption>
        <thead>
          <tr>
            <th scope="col">m</th>
            {table.lengthsM.map((l, i) => (
              <th key={l} scope="col" data-col={i}>
                {l}
                {table.heads?.[i] && <small>{table.heads[i]}</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([radius, ...t], r) => (
            <tr key={radius}>
              <th scope="row" data-row={r}>
                {radius}
              </th>
              {table.lengthsM.map((l, i) => (
                <td key={l} data-cell={`${r}:${i}`}>
                  {t[i] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {notes.length > 0 && <p className="extra__fine">{dotted(notes)}</p>}
    </>
  );
}

/** Chapter 3 of the truck crane. */
export const TruckTablePanel = () => (
  <div className="extra">
    <LoadTableView table={FETC.table} />
  </div>
);

/** Capacity with the lattice jib, in kg. The columns of the fitted length and angle stand out. */
export function JibTableView() {
  const { lengthsM, offsetsDeg, rows } = FETC.jib;
  const jib = useExperienceStore((s) => s.attachments.latticeJib);
  const offset = useExperienceStore((s) => s.attachments.jibOffset);
  const chosen = jib === 'none' ? -1 : (jib === 'short' ? 0 : 1) * offsetsDeg.length + offsetsDeg.indexOf(offset);
  return (
    <table className="chart chart--matrix chart--jib">
      <caption>
        Capacity with the jib
        <small>Kilograms, main boom at {Math.max(...FETC.boom.lengthsM)} m, by boom angle and jib offset</small>
      </caption>
      <thead>
        <tr>
          <th rowSpan={2} scope="col">
            Boom
          </th>
          {lengthsM.map((l) => (
            <th key={l} colSpan={offsetsDeg.length} scope="colgroup">
              {l} m jib
            </th>
          ))}
        </tr>
        <tr>
          {lengthsM.flatMap((l, i) =>
            offsetsDeg.map((o, j) => (
              <th key={`${l}${o}`} scope="col" className={chosen === i * offsetsDeg.length + j ? 'is-col' : undefined}>
                {o}°
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map(([angle, ...kg]) => (
          <tr key={angle}>
            <th scope="row">{angle}°</th>
            {kg.map((v, i) => (
              <td key={i} className={chosen === i ? 'is-col' : undefined}>
                {fmt.kg(v).replace(/\D+$/, '')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
