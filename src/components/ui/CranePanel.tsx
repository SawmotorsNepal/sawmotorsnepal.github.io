import { CRANE_DRIVE_ROWS, craneBelow, craneChanges } from '../../data/craneComparison';
import { ALL_CRANES, craneModel, fmt } from '../../data/machines';
import { switchCrane } from '../../lib/navigate';
import { useExperienceStore } from '../../store/useExperienceStore';
import { Segmented } from './AttachmentToggles';
import { Changes, ModelTable } from './ModelPanel';

/** The crane on stage. Switching it keeps the place in the story. */
export const useCrane = () => craneModel(useExperienceStore((s) => s.crane));

export function CraneSwitch() {
  const crane = useCrane();
  return <Segmented label="Crane" value={crane.id} options={ALL_CRANES.map((m) => ({ id: m.id, label: `${fmt.name(m.model)}, ${m.capacityT}\u00a0T` }))} onChange={switchCrane} />;
}

/** Chapter 1: pick a crane, then see only what sets it apart from the next one down. */
export function CraneModelPanel() {
  const crane = useCrane();
  const below = craneBelow(crane);
  return (
    <div className="extra">
      <CraneSwitch />
      {below && <Changes from={fmt.name(below.model)} changes={craneChanges(below, crane)} />}
    </div>
  );
}

/** Chapter 4: the drive figures of all cranes. */
export function CraneDrivePanel() {
  return (
    <div className="extra">
      <CraneSwitch />
      <ModelTable name="Crane" models={ALL_CRANES} active={useCrane()} columns={CRANE_DRIVE_ROWS} />
    </div>
  );
}
