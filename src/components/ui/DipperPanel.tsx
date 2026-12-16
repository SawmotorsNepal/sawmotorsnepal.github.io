import { useRef } from 'react';
import { FBL, fmt, type DipperFigures, type DipperMode } from '../../data/machines';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { useTicker } from './useTicker';

/** `phases` are the steps of the dig cycle (DIG_PHASES) in which a row is live. */
const ROWS: { key: keyof DipperFigures; label: string; phases: number[] }[] = [
  { key: 'maxDigDepthM', label: 'Max dig depth', phases: [4, 5] },
  { key: 'reachGroundToSlewCentreM', label: 'Ground reach, slew centre', phases: [3] },
  { key: 'reachGroundToRearWheelCentreM', label: 'Ground reach, rear wheel', phases: [] },
  { key: 'maxWorkingHeightM', label: 'Max working height', phases: [9] },
  { key: 'reachFullHeightToSlewCentreM', label: 'Reach at full height', phases: [8] },
  { key: 'maxLoadOverHeightM', label: 'Max load-over height', phases: [6, 7] },
  { key: 'sideReachToCentreLineM', label: 'Side reach, centre line', phases: [] },
  { key: 'bucketRotationDeg', label: 'Bucket rotation', phases: [8, 9] },
];

const L = FBL.loader;
const LOADER_ROWS: { label: string; value: string; phases: number[] }[] = [
  { label: 'Bucket pin height', value: fmt.m(L.bucketPinHeightM, 2), phases: [0] },
  { label: 'Full operating height', value: fmt.m(L.fullOperatingHeightM, 2), phases: [0] },
  { label: 'Load-over height', value: fmt.m(L.loadOverHeightM, 2), phases: [0] },
  { label: 'Dump height at 40°', value: fmt.m(L.dumpHeightAt40DegM, 2), phases: [1] },
  { label: 'Reach, full height, dumped (40°)', value: fmt.m(L.reachAtFullHeightDumpedM, 2), phases: [1] },
  { label: 'Max reach at full height', value: fmt.m(L.maxReachAtFullHeightM, 2), phases: [1] },
  { label: 'Dump angle', value: `${L.dumpAngleDeg}°`, phases: [1] },
  { label: 'Reach at ground', value: fmt.m(L.reachAtGroundM, 2), phases: [2] },
  { label: 'Dig depth below ground', value: fmt.m(L.digDepthBelowGroundM, 2), phases: [2] },
  { label: 'Rollback at ground', value: `${L.rollbackAtGroundDeg}°`, phases: [] },
  { label: 'Breakout force, arm', value: fmt.kgf(L.breakoutForceKgf), phases: [] },
];

const MODES: { id: DipperMode; label: string; column: string }[] = [
  { id: 'standard', label: 'Standard', column: 'Standard' },
  { id: 'retracted', label: 'Extendible, in', column: 'Ext. in' },
  { id: 'extended', label: 'Extendible, out', column: 'Ext. out' },
];

const val = (key: keyof DipperFigures, n: number) => (key === 'bucketRotationDeg' ? `${n}°` : fmt.m(n, 2));

/** Dipper selector, the published excavator table and the loader table (live phase highlighted). */
export function DipperPanel() {
  const dipper = useExperienceStore((s) => s.dipper);
  const setDipper = useExperienceStore((s) => s.setDipper);
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const loaderRows = useRef<(HTMLTableRowElement | null)[]>([]);
  const last = useRef(-2);

  useTicker(() => {
    const phase = transient.telemetry.digPhase;
    if (phase === last.current) return;
    last.current = phase;
    ROWS.forEach((r, i) => rows.current[i]?.classList.toggle('is-live', r.phases.includes(phase)));
    LOADER_ROWS.forEach((r, i) => loaderRows.current[i]?.classList.toggle('is-live', r.phases.includes(phase)));
  });

  const x = FBL.excavator;
  return (
    <div className="extra">
      <div className="seg-group">
        <span className="seg-group__label">Dipper (the extendible one is optional)</span>
        <div className="seg" role="radiogroup" aria-label="Dipper">
          {MODES.map((m) => (
            <button key={m.id} role="radio" aria-checked={dipper === m.id} className={`seg__btn ${dipper === m.id ? 'is-active' : ''}`} onClick={() => setDipper(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <table className="chart chart--wide">
        <thead>
          <tr>
            <th>Backhoe</th>
            {MODES.map((m) => (
              <th key={m.id} className={dipper === m.id ? 'is-col' : ''}>
                {m.column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r, i) => (
            <tr key={r.key} ref={(el) => void (rows.current[i] = el)}>
              <td>{r.label}</td>
              {MODES.map((m) => (
                <td key={m.id} className={dipper === m.id ? 'is-col' : ''}>
                  {val(r.key, FBL.dipper[m.id][r.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="extra__fine">
        King post travel {fmt.m(x.kingPostTravelM, 2)}. Standard dipper: {fmt.kgf(x.dipperTearoutKgf)} tearout force, {fmt.m(x.reachToStabilizerM, 2)} ground reach from the
        stabilizer. Total travel length {fmt.mm(FBL.dipper.totalTravelLengthMm)}, total travel clearance {fmt.mm(FBL.dipper.totalTravelClearanceMm)}.
      </p>
      <table className="chart chart--wide">
        <thead>
          <tr>
            <th>Loader</th>
            <th className="is-col">{L.bucketCapacityM3} m³ bucket</th>
          </tr>
        </thead>
        <tbody>
          {LOADER_ROWS.map((r, i) => (
            <tr key={r.label} ref={(el) => void (loaderRows.current[i] = el)}>
              <td>{r.label}</td>
              <td className="is-col">{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
