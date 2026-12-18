import { useRef } from 'react';
import { changesBetween, DRIVE_ROWS, modelBelow, WORK_ROWS, type ClassRow } from '../../data/tractorComparison';
import { DRIVE_LABEL, driveFor, drivesOf, figuresOf, productOfModel, tractorModel, TRACTORS, type DriveType, type TractorModel } from '../../data/tractors';
import { HITCH_PHASES } from '../canvas/machines/tractor/tractorChoreography';
import { switchTractor } from '../../lib/navigate';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { Segmented } from './AttachmentToggles';
import { Changes, ClassTable } from './ModelPanel';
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
  return (
    <div className="extra">
      <ModelSwitch />
      <DriveSwitch />
      {below && <Changes from={below.name} changes={changesBetween(below, model, drive)} />}
    </div>
  );
}

/** The models of one power class side by side, each with the chosen drive where it has it. */
function PowerClassTable({ rows }: { rows: readonly ClassRow[] }) {
  const { model, drive } = useTractor();
  const { models, model: name } = TRACTORS[productOfModel(model.id)];
  return <ClassTable name={name} models={models} active={model} rows={rows.map((r) => ({ label: r.label, value: (m: TractorModel) => r.value(m, figuresOf(m, drive)) }))} />;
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
      <PowerClassTable rows={WORK_ROWS} />
      <p className="extra__fine">The lift height, the tool and the speed on screen are illustrative: one turn of the PTO takes 0.11 s at {model.pto.rpm} rpm. Capacity and speeds are the published figures.</p>
    </div>
  );
}

/** Chapter 4: two against four driven wheels, and the drive figures of the class. */
export function TractorDrivePanel() {
  const { model } = useTractor();
  const siblings = TRACTORS[productOfModel(model.id)].models;
  return (
    <div className="extra">
      <DriveSwitch />
      <PowerClassTable rows={DRIVE_ROWS} />
      {siblings.length > 1 && <p className="extra__fine">Turning circle: diameter{siblings.some((m) => Object.values(m.drives).some((f) => f.turningMm.withBrakes?.radiusM)) ? '' : ' to the left'}, with one rear wheel braked.</p>}
    </div>
  );
}
