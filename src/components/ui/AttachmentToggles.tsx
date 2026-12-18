import { FBL, FETC, FSD, type CompactorModel, type DrumType } from '../../data/machines';
import { dotted } from '../../lib/text';
import { fittings } from '../../data/tractorChapters';
import { driveFor, figuresOf, tractorModel } from '../../data/tractors';
import { useExperienceStore, useStageSpec, type BackhoeTool, type CraneHookTool, type LatticeJib, type LoaderTool } from '../../store/useExperienceStore';
import { JibTableView } from './LoadTable';

function Toggle({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={`toggle ${on ? 'is-on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="toggle__knob" aria-hidden="true" />
      <span className="toggle__label">{label}</span>
      {note && <span className="toggle__note">{note}</span>}
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg-group">
      <span className="seg-group__label">{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} role="radio" aria-checked={value === o.id} className={`seg__btn ${value === o.id ? 'is-active' : ''}`} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Each needs its entry among the options of the crane's leaflet. */
const HOOK_TOOLS: { id: CraneHookTool; label: string; option?: RegExp }[] = [
  { id: 'none', label: 'Hook' },
  { id: 'manBasket', label: 'Man basket', option: /basket/i },
  { id: 'fork', label: 'Fork', option: /^fork/i },
  { id: 'ram', label: 'Ram', option: /^ram/i },
];

const BACKHOE_TOOLS: { id: BackhoeTool; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  ...FBL.excavatorBucketsM3.map((v) => ({
    id: (v === 0.09 ? 'bucket009' : v === 0.12 ? 'bucket012' : 'bucket030') as BackhoeTool,
    label: `${v.toFixed(2)} m³`,
  })),
  { id: 'rockBreaker', label: 'Rock breaker' },
];

const LOADER_TOOLS: { id: LoaderTool; label: string }[] = [
  { id: 'standard', label: `${FBL.loader.bucketCapacityM3} m³ standard` },
  { id: 'forks', label: 'Forks over bucket' },
  { id: 'sixInOne', label: '6-in-1' },
];

export const MODEL_OPTIONS = (Object.keys(FSD.models) as CompactorModel[]).map((id) => ({ id, label: FSD.models[id].name }));
export const DRUM_OPTIONS = (Object.keys(FSD.drumNames) as DrumType[]).map((id) => ({ id, label: FSD.drumNames[id] }));

const JIBS: { id: LatticeJib; label: string }[] = [{ id: 'none', label: 'Folded away' }, ...FETC.jib.lengthsM.map((l, i) => ({ id: (i ? 'long' : 'short') as LatticeJib, label: `${l} m` }))];
const JIB_OFFSETS = FETC.jib.offsetsDeg.map((o) => ({ id: String(o), label: `${o}°` }));

/** Chapter 5 optional-equipment controls (reset to defaults on every product click). */
export function AttachmentToggles() {
  const a = useExperienceStore((s) => s.attachments);
  const set = useExperienceStore((s) => s.setAttachment);
  const model = useExperienceStore((s) => s.compactorModel);
  const setModel = useExperienceStore((s) => s.setCompactorModel);
  const drum = useExperienceStore((s) => s.drum);
  const setDrum = useExperienceStore((s) => s.setDrum);
  const tractorId = useExperienceStore((s) => s.tractor);
  const wanted = useExperienceStore((s) => s.drive);
  const m = useStageSpec();

  if (m.kind === 'tractor') {
    const t = tractorModel(tractorId);
    const drive = driveFor(t, wanted);
    const has = fittings(t, drive);
    if (!Object.values(has).some(Boolean)) return null;
    return (
      <div className="extra">
        {has.front && (
          <Toggle
            label={t.look.weights.standard ? `${t.look.weights.count} front weights` : 'Hanging front weights'}
            note={t.look.weights.standard ? 'Standard' : 'Optional'}
            on={a.frontWeights ?? t.look.weights.standard}
            onChange={(v) => set('frontWeights', v)}
          />
        )}
        {has.rear && <Toggle label="Rear wheel weights" note={t.rearWeight === 'Yes' ? 'Available' : t.rearWeight!.replace(/ \(optional\)/i, ', optional')} on={a.rearWeights ?? /^One each/.test(t.rearWeight!)} onChange={(v) => set('rearWeights', v)} />}
        {t.trailerHitch && <Toggle label="Trailer hitch" note={t.trailerHitch} on={a.trailerHitch ?? t.trailerHitch === 'Standard'} onChange={(v) => set('trailerHitch', v)} />}
        {has.rops && <Toggle label="ROPS bar" note="Optional" on={a.ropsBar} onChange={(v) => set('ropsBar', v)} />}
        {has.beacon && <Toggle label="Beacon light" note="Switch on" on={a.beacon} onChange={(v) => set('beacon', v)} />}
        {figuresOf(t, drive).frontWeight === 'No' && <p className="extra__note">The 2WD version has no front weight carrier.</p>}
      </div>
    );
  }

  if (m.kind === 'crane') {
    const offers = (option: RegExp) => m.optionalEquipment.some((o) => option.test(o));
    const tools = HOOK_TOOLS.filter((t) => !t.option || offers(t.option));
    return (
      <div className="extra">
        {offers(/AC\) cabin/) && <Toggle label="AC cabin" note="Optional" on={a.acCabin} onChange={(v) => set('acCabin', v)} />}
        <Toggle label="Fly jib" note={`${m.chartLimits.flyJibMaxT} T max`} on={a.flyJib} onChange={(v) => set('flyJib', v)} />
        {tools.length > 1 && <Segmented label="Hook attachment" value={a.hookTool} options={tools} onChange={(v) => set('hookTool', v)} />}
        <Toggle label="Rotating beacon" note="Switch on" on={a.beacon} onChange={(v) => set('beacon', v)} />
        <p className="extra__fine">Also optional: {dotted(m.optionalEquipment.filter((o) => !/fly jib|basket|fork|^ram|AC\) cabin/i.test(o)))}</p>
      </div>
    );
  }

  if (m.kind === 'truck') {
    return (
      <div className="extra">
        <Segmented label="Lattice jib" value={a.latticeJib} options={JIBS} onChange={(v) => set('latticeJib', v)} />
        {a.latticeJib !== 'none' && <Segmented label="Offset to the boom" value={String(a.jibOffset)} options={JIB_OFFSETS} onChange={(v) => set('jibOffset', Number(v) as 0 | 15 | 30)} />}
        <JibTableView />
      </div>
    );
  }

  if (m.kind === 'compactor') {
    const p = m.pads;
    return (
      <div className="extra">
        <Segmented label="Model" value={model} options={MODEL_OPTIONS} onChange={setModel} />
        <Segmented label="Drum" value={drum} options={DRUM_OPTIONS} onChange={setDrum} />
        <p className="extra__note">
          {drum === 'std' && 'Smooth drum, pushed by the driven rear wheels.'}
          {drum === 'dd' && 'Smooth drum with its own drive. Better traction and compaction in loose soil and hilly areas.'}
          {drum === 'pd' && `Driven drum with ${p.count} pads, each ${p.heightMm} mm high with a ${p.areaCm2} cm² face. Suited to soils with a high clay content.`}
        </p>
        <Toggle label="Closed cab" note="As on the leaflet cover" on={a.closedCab} onChange={(v) => set('closedCab', v)} />
      </div>
    );
  }

  return (
    <div className="extra">
      <Segmented label="Loader bucket" value={a.loaderTool} options={LOADER_TOOLS} onChange={(v) => set('loaderTool', v)} />
      <Segmented label={`Backhoe tool (standard bucket ${m.excavator.bucketCapacityM3} m³)`} value={a.backhoeTool} options={BACKHOE_TOOLS} onChange={(v) => set('backhoeTool', v)} />
      <Toggle label="Quick coupler" note="Excavator buckets" on={a.quickCoupler} onChange={(v) => set('quickCoupler', v)} />
      <Toggle label="Magnet beacon light" note="Detachable" on={a.beacon} onChange={(v) => set('beacon', v)} />
      <Toggle label="Sun visor" on={a.sunVisor} onChange={(v) => set('sunVisor', v)} />
      <Toggle label="Heavy-duty tyres" note={m.optionalTyres.size} on={a.heavyDutyTyres} onChange={(v) => set('heavyDutyTyres', v)} />
      <Toggle label="AC / HVAC" on={a.acCabin} onChange={(v) => set('acCabin', v)} />
      <Toggle label="Telematics" on={a.telematics} onChange={(v) => set('telematics', v)} />
      <p className="extra__fine">Also optional: {dotted(m.optionalEquipment.filter((o) => /joystick|srs|extendible/i.test(o)))}</p>
    </div>
  );
}
