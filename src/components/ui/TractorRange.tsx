import { useEffect, useMemo, useState } from 'react';
import { NONE, sameFigure, TRACTOR_ROWS, tractorCell } from '../../data/tractorComparison';
import { ALL_TRACTORS, cylindersText, DRIVE_LABEL, driveFor, drivesOf, productOfModel, TRACTOR_ORDER, TRACTORS, type DriveType, type TractorId, type TractorModel } from '../../data/tractors';
import { openProduct } from '../../lib/navigate';
import { countWord, grouped, tidy } from '../../lib/text';
import { useExperienceStore } from '../../store/useExperienceStore';
import { Segmented } from './AttachmentToggles';
import { CompareTable } from './CompareTable';
import { TractorSilhouette } from './TractorSilhouette';

type PowerFilter = 'all' | TractorId;
type DriveFilter = 'any' | DriveType;

const POWER: { id: PowerFilter; label: string }[] = [{ id: 'all', label: `All ${countWord(ALL_TRACTORS.length)}` }, ...TRACTOR_ORDER.map((id) => ({ id, label: TRACTORS[id].model }))];
const DRIVES: { id: DriveFilter; label: string }[] = [
  { id: 'any', label: 'Any drive' },
  { id: '2wd', label: '2WD' },
  { id: '4wd', label: '4WD' },
];

const weight = (m: TractorModel, only?: DriveType) => {
  const kg = drivesOf(m)
    .filter((d) => !only || d === only)
    .map((d) => m.drives[d]!.weightKg);
  return `${kg.map(grouped).join(' / ')} kg`;
};

/**
 * Chapter 6 of the tractors: every model drawn to one scale, with filters for power and
 * drive, and the full table of the models that are left.
 */
export function TractorRange() {
  const product = useExperienceStore((s) => s.activeProduct);
  const active = useExperienceStore((s) => s.tractor);
  // A class with a single model has nothing beside it, so it opens with the whole range.
  const own: PowerFilter = TRACTORS[product as TractorId]?.models.length > 1 ? (product as TractorId) : 'all';
  const [power, setPower] = useState<PowerFilter>(own);
  // On a phone a dozen tractors below each other are endless; there it opens with its own figures.
  useEffect(() => {
    if (own === 'all' && product in TRACTORS && matchMedia('(max-width: 760px)').matches) setPower(product as TractorId);
  }, [own, product]);
  const [drive, setDrive] = useState<DriveFilter>('any');
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const only = drive === 'any' ? undefined : drive;

  const models = useMemo(() => ALL_TRACTORS.filter((m) => (power === 'all' || productOfModel(m.id) === power) && (!only || m.drives[only])), [power, only]);
  // A figure that none of the chosen models has does not get a row.
  const known = useMemo(
    () => TRACTOR_ROWS.map((row) => ({ group: row.group, label: row.label, cells: models.map((m) => tractorCell(row, m, only)) })).filter((l) => l.cells.some((c) => c !== NONE)),
    [models, only],
  );
  const lines = onlyDifferences && models.length > 1 ? known.filter((l) => l.cells.some((c) => !sameFigure(c, l.cells[0]))) : known;

  return (
    <div className="range">
      <div className="range__filters">
        <Segmented label="Power" value={power} options={POWER} onChange={setPower} />
        <Segmented label="Drive" value={drive} options={DRIVES} onChange={setDrive} />
      </div>

      {models.length === 0 ? (
        <p className="range__empty">No tractor of this class comes with {only && DRIVE_LABEL[only]}. Choose another drive or power class.</p>
      ) : (
        <>
          <ul className="range__list" data-count={models.length}>
            {models.map((m) => (
              <li key={m.id}>
                <button className={`range__item ${m.id === active ? 'is-active' : ''}`} onClick={() => openProduct(productOfModel(m.id), m.id)}>
                  <TractorSilhouette model={m} drive={driveFor(m, only ?? '4wd')} />
                  <span className="range__name t-display">{m.name}</span>
                  <span className="range__figures">
                    <b>{m.engine.powerHp}&nbsp;HP</b>
                    <span>{cylindersText(m)}</span>
                    <span>{weight(m, only)}</span>
                    <span>{drivesOf(m).map((d) => DRIVE_LABEL[d]).join(' / ')}</span>
                  </span>
                  <span className="range__note">{tidy(m.highlight)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="range__scale">All side views are drawn to the same scale.</p>

          {models.length > 1 && (
            <button className={`toggle range__toggle ${onlyDifferences ? 'is-on' : ''}`} role="switch" aria-checked={onlyDifferences} onClick={() => setOnlyDifferences(!onlyDifferences)}>
              <span className="toggle__knob" aria-hidden="true" />
              <span className="toggle__label">Differences only</span>
              <span className="toggle__note">
                {lines.length} of {known.length} rows
              </span>
            </button>
          )}
          <CompareTable
            columns={models.map((m) => ({ id: m.id, name: m.name, short: m.short, title: `${m.engine.powerHp} HP, ${m.engine.cylinders} cyl.`, active: m.id === active, onExplore: () => openProduct(productOfModel(m.id), m.id) }))}
            lines={lines}
          />
        </>
      )}
    </div>
  );
}
