import { useRef } from 'react';
import { FSD, type DrumFigures, type DrumType, type VibrationFigures, type VibrationMode } from '../../data/machines';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { DRUM_OPTIONS, MODEL_OPTIONS, Segmented } from './AttachmentToggles';
import { grouped } from '../../lib/text';
import { useTicker } from './useTicker';

const VIBRATION_ROWS: { key: keyof VibrationFigures; label: string; unit: string }[] = [
  { key: 'amplitudeMm', label: 'Amplitude', unit: 'mm' },
  { key: 'frequencyHz', label: 'Frequency', unit: 'Hz' },
  { key: 'centrifugalKn', label: 'Centrifugal force', unit: 'kN' },
  { key: 'totalForceT', label: 'Total applied force', unit: 'T' },
];
const MODES: { id: VibrationMode; label: string }[] = [
  { id: 'high', label: 'High' },
  { id: 'low', label: 'Low' },
];

const WEIGHT_ROWS: { key: keyof DrumFigures; label: string; unit: string }[] = [
  { key: 'operatingWeightKg', label: 'Operating weight', unit: 'kg' },
  { key: 'drumModuleKg', label: 'Drum module', unit: 'kg' },
  { key: 'tyreModuleKg', label: 'Tyre module', unit: 'kg' },
  { key: 'staticLinearLoadKgCm', label: 'Static linear load', unit: 'kg/cm' },
  { key: 'gradeabilityPct', label: 'Gradeability', unit: '%' },
];
const DRUMS = Object.keys(FSD.drumNames) as DrumType[];

/**
 * Model and drum selector with the two published tables. The vibration setting that the
 * machine is running right now is lit (live), the chosen drum is marked in orange.
 */
export function CompactionPanel() {
  const modelId = useExperienceStore((s) => s.compactorModel);
  const setModel = useExperienceStore((s) => s.setCompactorModel);
  const drum = useExperienceStore((s) => s.drum);
  const setDrum = useExperienceStore((s) => s.setDrum);
  const model = FSD.models[modelId];
  const table = useRef<HTMLTableElement>(null);

  useTicker(() => {
    const el = table.current;
    if (el && el.dataset.live !== transient.telemetry.vibration) el.dataset.live = transient.telemetry.vibration;
  });

  return (
    <div className="extra">
      <Segmented label="Model" value={modelId} options={MODEL_OPTIONS} onChange={setModel} />
      <Segmented label="Drum" value={drum} options={DRUM_OPTIONS} onChange={setDrum} />
      <table className="chart chart--wide chart--modes" ref={table}>
        <thead>
          <tr>
            <th>Vibration</th>
            {MODES.map((v) => (
              <th key={v.id} data-mode={v.id}>
                {v.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {VIBRATION_ROWS.map((r) => (
            <tr key={r.key}>
              <td>{r.label}</td>
              {MODES.map((v) => (
                <td key={v.id} data-mode={v.id}>
                  {model.vibration[v.id][r.key]} {r.unit}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <table className="chart chart--wide">
        <thead>
          <tr>
            <th>{model.name}</th>
            {DRUMS.map((d) => (
              <th key={d} className={drum === d ? 'is-col' : ''}>
                {FSD.drumNames[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WEIGHT_ROWS.map((r) => (
            <tr key={r.key}>
              <td>
                {r.label}, {r.unit}
              </td>
              {DRUMS.map((d) => (
                <td key={d} className={drum === d ? 'is-col' : ''}>
                  {grouped(model.drums[d][r.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="extra__fine">
        Pad foot drum: {FSD.pads.count} pads, {FSD.pads.heightMm} mm high, {FSD.pads.areaCm2} cm² each. The soil and the waves in it are illustrative: the leaflet gives no
        compaction depth. Vibration is shown slowed down and enlarged.
      </p>
    </div>
  );
}
