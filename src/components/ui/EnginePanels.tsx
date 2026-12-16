import { useRef, type CSSProperties } from 'react';
import { stationsFor, type EngineScene } from '../../data/engineScenes';
import { enginesOf, FORMA_MACHINES, FORMA_ORDER, MACHINES } from '../../data/machines';
import { ALL_TRACTORS, driveFor, tractorModel } from '../../data/tractors';
import { STROKES } from '../../lib/engineCycle';
import { tidy } from '../../lib/text';
import { transient, useExperienceStore } from '../../store/useExperienceStore';
import { setText, useTicker } from './useTicker';

const ILLUSTRATIVE: Record<EngineScene, string> = {
  power: 'Illustrative engine in slow motion: at 2200 RPM one turn takes 0.03 s. Power, speed and torque are the published figures.',
  coolant: 'Illustrative engine and colours. The leaflets state water cooling but no coolant temperature or flow rate.',
  exhaust: 'Illustrative layout and colours. The leaflets give the emission stage but no exhaust temperature or flow rate.',
};
const ILLUSTRATIVE_TRACTOR: Record<EngineScene, string> = {
  power: 'Illustrative engine in slow motion: at 2000 rpm one turn takes 0.03 s. Power, torque and cylinders are the published figures.',
  coolant: 'Illustrative engine and colours. The leaflets give no coolant temperature or flow rate.',
  exhaust: 'Illustrative layout and colours. The leaflets give no emission stage, exhaust temperature or flow rate.',
};

const useFitted = () => {
  const m = MACHINES[useExperienceStore((s) => s.activeProduct)];
  const tractor = tractorModel(useExperienceStore((s) => s.tractor));
  const drive = driveFor(tractor, useExperienceStore((s) => s.drive));
  return { m, tractor, drive };
};

/** Numbered steps that match the markers on the running engine. */
function Steps({ scene }: { scene: EngineScene }) {
  const { m, tractor, drive } = useFitted();
  const list = useRef<HTMLOListElement>(null);
  // The radiator step stays dimmed until the thermostat opens.
  useTicker(() => {
    if (scene === 'coolant') list.current?.lastElementChild?.classList.toggle('is-off', transient.telemetry.thermostatPct < 5);
  });
  return (
    <ol className="steps" ref={list}>
      {stationsFor(scene, m, tractor, drive).map((s, i) => (
        <li key={s.name}>
          <b>{i + 1}</b>
          <span>
            <strong>{s.name}</strong> {s.role}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Fine({ scene }: { scene: EngineScene }) {
  const { m } = useFitted();
  return <p className="extra__fine">{tidy((m.kind === 'tractor' ? ILLUSTRATIVE_TRACTOR : ILLUSTRATIVE)[scene])}</p>;
}

/** Colour scale of a flow, from its inlet to its hottest point. */
const Scale = ({ kind, from, to }: { kind: 'coolant' | 'gas'; from: string; to: string }) => (
  <p className={`flow-scale flow-scale--${kind}`} aria-label={`Colour scale from ${from} to ${to}`}>
    <span>{from}</span>
    <i aria-hidden="true" />
    <span>{to}</span>
  </p>
);

/** What each cylinder is doing right now. */
function Strokes() {
  const { m, tractor } = useFitted();
  const count = m.kind === 'tractor' ? tractor.engine.cylinders : 4;
  const cells = useRef<(HTMLLIElement | null)[]>([]);
  const last = useRef('');
  useTicker(() => {
    const { strokes } = transient.telemetry;
    const key = strokes.join();
    if (key === last.current) return;
    last.current = key;
    strokes.forEach((stroke, i) => {
      const el = cells.current[i];
      if (!el) return;
      el.dataset.stroke = String(stroke);
      setText(el.lastElementChild as HTMLElement, STROKES[stroke]);
    });
  });
  return (
    <ul className="strokes" data-cylinders={count} aria-label="Stroke of each cylinder, live">
      {Array.from({ length: count }, (_, i) => i + 1).map((n, i) => (
        <li key={n} ref={(el) => void (cells.current[i] = el)}>
          <b>Cyl {n}</b>
          <span>{STROKES[0]}</span>
        </li>
      ))}
    </ul>
  );
}

interface EngineRow {
  /** Product, or tractor model. */
  id: string;
  name: string;
  hp: number;
  note: string;
}

/** Rated power of every engine on the leaflets. */
const ENGINE_ROWS: EngineRow[] = FORMA_ORDER.flatMap((id) =>
  enginesOf(FORMA_MACHINES[id]).map((e): EngineRow => ({ id, name: e.variant ?? FORMA_MACHINES[id].model, hp: e.powerHp, note: e.make })),
);
const TRACTOR_ROWS: EngineRow[] = ALL_TRACTORS.map((t) => ({ id: t.id, name: t.name, hp: t.engine.powerHp, note: `${t.engine.cylinders} cyl.${t.engine.turbo ? ' turbo' : ''}` }));

/** One hue, values written out; the machine on stage is the highlighted one. */
function PowerChart() {
  const { m, tractor } = useFitted();
  const rows = m.kind === 'tractor' ? TRACTOR_ROWS : ENGINE_ROWS;
  const chosen = m.kind === 'tractor' ? tractor.id : m.id;
  const most = Math.max(...rows.map((r) => r.hp));
  return (
    <table className="chart chart--power">
      <caption>Rated power across the range</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={r.id === chosen ? 'is-chosen' : ''}>
            <th scope="row">{r.name}</th>
            <td className="chart__bar" aria-hidden="true">
              <i style={{ '--v': r.hp / most } as CSSProperties} />
            </td>
            <td>{`${r.hp}\u00a0HP`}</td>
            <td>{r.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PowerPanel() {
  return (
    <div className="extra">
      <Strokes />
      <Steps scene="power" />
      <PowerChart />
      <Fine scene="power" />
    </div>
  );
}

export function CoolantPanel() {
  const loop = useRef<HTMLParagraphElement>(null);
  useTicker(() => {
    const open = transient.telemetry.thermostatPct;
    setText(loop.current, open < 5 ? 'Engine cold: short loop through the bypass' : open < 95 ? 'Thermostat opening' : 'Engine warm: full loop through the radiator');
  });
  return (
    <div className="extra">
      <p className="live-note" ref={loop} />
      <Steps scene="coolant" />
      <Scale kind="coolant" from="Cold" to="Hot" />
      <Fine scene="coolant" />
    </div>
  );
}

export function ExhaustPanel() {
  const { m, tractor } = useFitted();
  const end = m.kind === 'tractor' && tractor.id === 'veer3000' ? 'outlet' : 'stack';
  return (
    <div className="extra">
      <Steps scene="exhaust" />
      <Scale kind="gas" from={`Leaving the ${end}`} to="Leaving the cylinders" />
      <Fine scene="exhaust" />
    </div>
  );
}
