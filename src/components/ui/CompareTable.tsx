import { useState, type CSSProperties } from 'react';
import { NA } from '../../data/comparison';

export interface CompareColumn {
  id: string;
  name: string;
  /** Label on phones, where space is short. */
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
 * Side-by-side specification table; column headers re-enter at Chapter 1. Phones get another
 * shape (see sheet.css), so nothing has to be scrolled sideways: the groups fold, up to three
 * machines stand in columns under their names, and more of them are listed line by line.
 */
export function CompareTable({ columns, lines, notes = {}, variant }: { columns: readonly CompareColumn[]; lines: readonly CompareLine[]; notes?: Partial<Record<string, string>>; variant: 'forma' | 'ace' }) {
  /** Only phones fold the groups. The first one is open, so it is clear what is inside. */
  const [folds, setFolds] = useState<Partial<Record<string, boolean>>>({});
  const first = lines[0]?.group;
  const isOpen = (group: string) => folds[group] ?? group === first;
  let lastGroup = '';
  return (
    <div className={`compare compare--${variant}`} data-columns={columns.length} role="region" aria-label="Specification comparison" tabIndex={0}>
      <table className="compare__table" style={{ '--columns': columns.length } as CSSProperties}>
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
            const open = isOpen(line.group);
            return [
              groupRow && (
                <tr key={`g-${line.group}`} className="compare__group">
                  <th colSpan={columns.length + 1} scope="colgroup">
                    <span className="compare__heading t-display">{line.group}</span>
                    <button className="compare__fold t-display" aria-expanded={open} onClick={() => setFolds({ ...folds, [line.group]: !open })}>
                      {line.group}
                    </button>
                    {notes[line.group] && <small data-folded={open ? undefined : ''}>{notes[line.group]}</small>}
                  </th>
                </tr>
              ),
              <tr key={`${line.group}-${line.label}`} data-folded={open ? undefined : ''}>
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
