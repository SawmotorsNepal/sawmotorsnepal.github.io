import { NA } from '../../data/comparison';

export interface CompareColumn {
  id: string;
  name: string;
  /** Label on phones, where the table becomes a list. */
  short: string;
  title: string;
  active: boolean;
  onExplore: () => void;
}
export interface CompareLine {
  group: string;
  label: string;
  cells: readonly string[];
}

/**
 * Side-by-side specification table; column headers re-enter at Chapter 1. On phones each row
 * becomes a small list with one line per machine (see sheet.css), so nothing has to be
 * scrolled sideways.
 */
export function CompareTable({ columns, lines, notes = {}, variant }: { columns: readonly CompareColumn[]; lines: readonly CompareLine[]; notes?: Partial<Record<string, string>>; variant: 'forma' | 'ace' }) {
  let lastGroup = '';
  return (
    <div className={`compare compare--${variant}`} data-columns={columns.length} role="region" aria-label="Specification comparison" tabIndex={0}>
      <table className="compare__table" style={{ '--columns': columns.length } as React.CSSProperties}>
        <thead>
          <tr>
            <th scope="col" className="compare__corner">
              Specification
            </th>
            {columns.map((c) => (
              <th key={c.id} scope="col" className={c.active ? 'is-active' : ''}>
                <span className="compare__model t-display">{c.name}</span>
                <span className="compare__short t-display">{c.short}</span>
                <span className="compare__title">{c.title}</span>
                <button className="compare__cta" aria-label={`Explore ${c.name}`} onClick={c.onExplore}>
                  Explore <span>{c.name}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => {
            const groupRow = line.group !== lastGroup;
            lastGroup = line.group;
            return [
              groupRow && (
                <tr key={`g-${line.group}`} className="compare__group">
                  <th colSpan={columns.length + 1} scope="colgroup">
                    <span className="t-display">{line.group}</span>
                    {notes[line.group] && <small>{notes[line.group]}</small>}
                  </th>
                </tr>
              ),
              <tr key={`${line.group}-${line.label}`}>
                <th scope="row">{line.label}</th>
                {line.cells.map((text, i) => (
                  <td key={columns[i].id} data-model={columns[i].short} className={`${columns[i].active ? 'is-active' : ''} ${text === NA ? 'is-none' : ''}`}>
                    {text}
                  </td>
                ))}
              </tr>,
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
