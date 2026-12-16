import { cell, COMPARE_ROWS, GROUP_NOTES } from '../../data/comparison';
import { FORMA_MACHINES, FORMA_ORDER } from '../../data/machines';
import { openProduct } from '../../lib/navigate';
import { useExperienceStore } from '../../store/useExperienceStore';
import { CompareTable } from './CompareTable';

/** The four FORMA machines side by side. */
export function SpecComparison() {
  const active = useExperienceStore((s) => s.activeProduct);
  const machines = FORMA_ORDER.map((id) => FORMA_MACHINES[id]);
  return (
    <CompareTable
      variant="forma"
      notes={GROUP_NOTES}
      columns={machines.map((m) => ({ id: m.id, name: m.model, short: m.short, title: m.type, active: active === m.id, onExplore: () => openProduct(m.id) }))}
      lines={COMPARE_ROWS.map((row) => ({ group: row.group, label: row.label, cells: machines.map((m) => cell(row, m)) }))}
    />
  );
}
