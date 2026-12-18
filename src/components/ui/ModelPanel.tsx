import { NONE, type Change } from '../../data/tractorComparison';

/** What sets a model apart from the next one down its category. */
export function Changes({ from, changes }: { from: string; changes: readonly Change[] }) {
  return (
    <details className="changes">
      <summary>
        What changes from the {from} <b>{changes.length}</b>
      </summary>
      <dl>
        {changes.map((c) => (
          <div key={c.label}>
            <dt>{c.label}</dt>
            <dd>
              <s>{c.from}</s> <span className="changes__to">{c.to}</span>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** The models of one category side by side, the one on stage marked. */
export function ClassTable<M extends { id: string; short: string }>({ name, models, active, rows }: { name: string; models: readonly M[]; active: M; rows: readonly { label: string; value: (m: M) => string | undefined }[] }) {
  if (models.length < 2) return null;
  return (
    <table className="chart chart--wide chart--class">
      <thead>
        <tr>
          <th>{name}</th>
          {models.map((m) => (
            <th key={m.id} className={m === active ? 'is-col' : ''}>
              {m.short}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td>{r.label}</td>
            {models.map((m) => (
              <td key={m.id} className={m === active ? 'is-col' : ''}>
                {r.value(m) ?? NONE}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The same for a category with many models: one line per model, the one on stage marked. */
export function ModelTable<M extends { id: string; short: string }>({ name, models, active, columns }: { name: string; models: readonly M[]; active: M; columns: readonly { label: string; unit: string; value: (m: M) => string }[] }) {
  return (
    <table className="chart chart--wide chart--models">
      <thead>
        <tr>
          <th scope="col">{name}</th>
          {columns.map((c) => (
            <th key={c.label} scope="col">
              {c.label}
              <small>{c.unit}</small>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {models.map((m) => (
          <tr key={m.id} className={m === active ? 'is-row' : undefined}>
            <th scope="row">{m.short}</th>
            {columns.map((c) => (
              <td key={c.label}>{c.value(m)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
