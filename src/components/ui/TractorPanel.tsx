import { useRef } from 'react';
import { changesBetween, DRIVE_ROWS, modelBelow, NONE, WORK_ROWS, type ClassRow } from '../../data/tractorComparison';
import { DRIVE_LABEL, driveFor, drivesOf, figuresOf, productOfModel, tractorModel, TRACTORS, type DriveType, type TractorModel } from '../../data/tractors';
import { HITCH_PHASES } from '../canvas/machines/tractor/tractorChoreography';
import { switchTractor } from '../../lib/navigate';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { Segmented } from './AttachmentToggles';
import { setText, useTicker } from './useTicker';

/** Model and drive of the tractor on stage. Switching keeps the place in the story. */
export function useTractor(): { model: TractorModel; drive: DriveType } {
  const model = tractorModel(useExperienceStore((s) => s.tractor));
  const drive = useExperienceStore((s) => s.drive);
  return { model, drive: driveFor(model, drive) };
}

function ModelSwitch() {
  const { model, drive } = useTractor();
  const siblings = TRACTORS[productOfModel(model.id)].models;
  if (siblings.length < 2) return null;
  return <Segmented label="Model" value={model.id} options={siblings.map((m) => ({ id: m.id, label: m.name }))} onChange={(id) => switchTractor(id, drive)} />;
}

function DriveSwitch() {
  const { model, drive } = useTractor();
  const drives = drivesOf(model);
  if (drives.length < 2) return <p className="extra__note">Only available with {drives[0] === '4wd' ? 'four driven wheels (4WD)' : 'two driven wheels (2WD)'}.</p>;
  return <Segmented label="Drive" value={drive} options={drives.map((d) => ({ id: d, label: `${DRIVE_LABEL[d]}${d === '4wd' ? ', all four wheels' : ', rear wheels'}` }))} onChange={(d) => switchTractor(model.id, d)} />;
}

/** Chapter 1: pick a model, then see only what sets it apart from the next one down. */
export function TractorModelPanel() {
  const { model, drive } = useTractor();
  const below = modelBelow(model);
  const changes = below ? changesBetween(below, model, drive) : [];
  return (
    <div className="extra">
      <ModelSwitch />
      <DriveSwitch />
      {below && (
        <details className="changes">
          <summary>
            What changes from the {below.name} <b>{changes.length}</b>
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
      )}
    </div>
  );
}

/** The models of one power class side by side, the one on stage marked. */
function ClassTable({ rows }: { rows: readonly ClassRow[] }) {
  const { model, drive } = useTractor();
  const { models, model: name } = TRACTORS[productOfModel(model.id)];
  if (models.length < 2) return null;
  return (
    <table className="chart chart--wide chart--class">
      <thead>
        <tr>
          <th>{name}</th>
          {models.map((m) => (
            <th key={m.id} className={m === model ? 'is-col' : ''}>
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
              <td key={m.id} className={m === model ? 'is-col' : ''}>
                {r.value(m, figuresOf(m, drive)) ?? NONE}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Chapter 3: what the linkage is doing right now, and the lift figures of the class. */
export function TractorWorkPanel() {
  const { model } = useTractor();
  const note = useRef<HTMLParagraphElement>(null);
  useTicker(() => {
    const { hitchPhase, ptoOn } = transient.telemetry;
    const phase = hitchPhase >= 0 ? HITCH_PHASES[hitchPhase].label : 'Coupled';
    setText(note.current, ptoOn ? `PTO engaged: ${model.pto.rpm} rpm at the shaft` : phase === 'PTO work' ? 'PTO starting' : `Linkage: ${phase.toLowerCase()}`);
  });
  return (
    <div className="extra">
      <p className="live-note" ref={note} />
      <ModelSwitch />
      <ClassTable rows={WORK_ROWS} />
      <p className="extra__fine">The lift height, the tool and the speed on screen are illustrative: one turn of the PTO takes 0.11 s at {model.pto.rpm} rpm. Capacity and speeds are the published figures.</p>
    </div>
  );
}

/** Chapter 4: two against four driven wheels, and the drive figures of the class. */
export function TractorDrivePanel() {
  const { model } = useTractor();
  return (
    <div className="extra">
      <DriveSwitch />
      <ClassTable rows={DRIVE_ROWS} />
      {TRACTORS[productOfModel(model.id)].models.length > 1 && <p className="extra__fine">Turning circle: diameter to the left, with one rear wheel braked.</p>}
    </div>
  );
}
