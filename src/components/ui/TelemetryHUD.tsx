import { useMemo, useRef } from 'react';
import { enginesOf, fmt, getBoomVariant, type CompactorSpec, type CraneSpec, type FormaSpec, type MachineKind, type TruckCraneSpec } from '../../data/machines';
import { DRIVE_LABEL, driveFor, figuresOf, liftText, metres, tractorModel, type DriveType, type TractorModel } from '../../data/tractors';
import { transient, useExperienceStore, useStageSpec, type ChapterIndex, type Telemetry } from '../../store/useExperienceStore';
import { DIG_PHASES } from '../canvas/machines/backhoe/backhoeChoreography';
import { COMPACT_PHASES } from '../canvas/machines/compactor/compactorChoreography';
import { HITCH_PHASES } from '../canvas/machines/tractor/tractorChoreography';
import { hasAts, type EngineScene } from '../../data/engineScenes';
import { layout } from '../../lib/layout';
import { grouped } from '../../lib/text';
import { setText, useTicker } from './useTicker';

interface Row {
  label: string;
  value: (t: Telemetry) => string;
  accent?: boolean;
  /** Left out on phones, where the panel below gives the figure anyway. */
  minor?: boolean;
  /** Marks a simulated reading; the text explains it on hover. */
  sim?: string;
}

// Signs follow the DISPLAYED value, so a hair below zero never reads “−0.0”.
const deg = (n: number) => `${n > -0.05 ? '+' : '−'}${Math.abs(n).toFixed(1)}°`;
const m1 = (n: number) => `${n.toFixed(2)} m`;
const pct = (n: number) => `${Math.round(n)} %`;
const flow = (d: number) => (d > 0 ? 'EXTEND ▲' : d < 0 ? 'RETRACT ▼' : 'HOLD ■');
const stat = (s: string) => () => s;

const SIM_NOTE = 'Simulated from actuator velocity. Illustrative, not a measured value.';

const LUFF_NOTE = 'Angle of the drawn boom. The leaflet gives no luffing range.';
const ENGINE_NOTE = 'Simulated from the scroll position. Illustrative, not a measured value.';

/** Gauge in the cluster's header for each engine scene. */
const GAUGES: Record<EngineScene, { label: string; value: (t: Telemetry) => number }> = {
  power: { label: 'Engine speed', value: (t) => t.engineSpeedPct },
  coolant: { label: 'Engine heat', value: (t) => t.coolantHeatPct },
  exhaust: { label: 'Turbo speed', value: (t) => t.engineSpeedPct },
};

/** Short emission stage for the gauge-sized reading, where the full text is too long. */
const EMISSION: Partial<Record<MachineKind, string>> = { backhoe: 'IIIA / BS III', compactor: 'BS-IV' };

/** The compactor has versions, so its readings follow the chosen model and drum. */
const version = (m: CompactorSpec) => {
  const { compactorModel, drum } = useExperienceStore.getState();
  const model = m.models[compactorModel];
  return { model, drum: model.drums[drum] };
};
const VIBRATION_LABEL = { off: 'Off', low: 'Low', high: 'High' } as const;

function compactorRows(m: CompactorSpec, chapter: ChapterIndex): Row[] {
  const setting = (t: Telemetry) => (t.vibration === 'off' ? null : version(m).model.vibration[t.vibration]);
  const weight: Row = { label: 'Operating weight', value: () => fmt.kg(version(m).drum.operatingWeightKg), accent: true };
  const linear: Row = { label: 'Static linear load', value: () => `${version(m).drum.staticLinearLoadKgCm} kg/cm` };
  switch (chapter) {
    case 1:
      return [
        weight,
        { label: 'Centrifugal force', value: () => `${version(m).model.vibration.high.centrifugalKn} kN` },
        linear,
        { label: 'Power', value: stat(`${m.engine.powerHp} HP`) },
      ];
    case 2:
      return [
        { label: 'Travel circuit load', value: (t) => pct(t.pressurePct), accent: true, sim: SIM_NOTE },
        { label: 'Vibration', value: (t) => VIBRATION_LABEL[t.vibration] },
        { label: 'Articulation', value: (t) => deg(t.steerDeg) },
        { label: 'Drive', value: stat('Hydrostatic') },
      ];
    case 3:
      return [
        { label: 'Pass', value: (t) => (t.compactPhase >= 0 ? COMPACT_PHASES[t.compactPhase].label : '—'), accent: true },
        { label: 'Amplitude', value: (t) => (setting(t) ? `${setting(t)!.amplitudeMm} mm` : 'Off') },
        { label: 'Frequency', value: (t) => (setting(t) ? `${setting(t)!.frequencyHz} Hz` : 'Off') },
        { label: 'Centrifugal force', value: (t) => `${setting(t)?.centrifugalKn ?? 0} kN` },
        { label: 'Total applied force', value: (t) => (setting(t) ? `${setting(t)!.totalForceT} T` : 'Weight only') },
        { ...linear, minor: true },
      ];
    case 4:
      return [
        { label: 'Articulation', value: (t) => `${deg(t.steerDeg)} / ±${m.steering.articulationDeg}°`, accent: true },
        { label: 'Oscillation', value: (t) => `${deg(t.oscillationDeg)} / ±${m.steering.oscillationDeg}°` },
        { label: 'Turning radius', value: stat(`${m.steering.turningRadiusMm.map(grouped).join(' / ')} mm`) },
        { label: 'Gradeability', value: () => `${version(m).drum.gradeabilityPct}%`, minor: true },
      ];
    case 5:
      return [weight, linear, { label: 'Height over canopy', value: stat(fmt.mm(m.dimensions.heightOverCanopyMm)) }];
    default:
      return [];
  }
}

/** Chapter 2, engine scenes. Published figures stay fixed; only `sim` rows move. */
function engineRows(m: FormaSpec, scene: EngineScene): Row[] {
  const engines = enginesOf(m);
  const rated = Math.max(...engines.map((e) => e.ratedRpm ?? 0));
  const hp = `${engines.map((e) => e.powerHp).join(' / ')} HP`;
  const torque = engines.flatMap((e) => (e.maxTorqueNm ? [e.maxTorqueNm] : []));
  switch (scene) {
    case 'power':
      return [
        { label: 'Rated power', value: stat(hp), accent: true },
        { label: 'Engine speed', value: (t) => (rated ? `${grouped(Math.round((t.engineSpeedPct * rated) / 5000) * 50)} RPM` : pct(t.engineSpeedPct)), sim: ENGINE_NOTE },
        ...(torque.length ? [{ label: 'Max torque', value: stat(`${torque.join(' / ')} Nm`) }] : rated ? [{ label: 'Rated speed', value: stat(`${grouped(rated)} RPM`) }] : []),
      ];
    case 'coolant':
      return [
        { label: 'Coolant loop', value: (t) => (t.thermostatPct < 50 ? 'Bypass' : 'Radiator'), accent: true },
        { label: 'Engine heat', value: (t) => pct(t.coolantHeatPct), sim: ENGINE_NOTE },
        { label: 'Thermostat', value: (t) => (t.thermostatPct < 5 ? 'CLOSED' : t.thermostatPct > 95 ? 'OPEN' : `${pct(t.thermostatPct)} open`), sim: ENGINE_NOTE },
        { label: 'Power', value: stat(hp) },
      ];
    case 'exhaust':
      return [
        { label: 'Emission stage', value: stat(EMISSION[m.kind] ?? engines[0].emission), accent: true },
        { label: 'Turbo speed', value: (t) => pct(t.engineSpeedPct), sim: ENGINE_NOTE },
        { label: 'After-treatment', value: stat(m.kind === 'compactor' ? 'AdBlue' : hasAts(m) ? 'ATS' : m.kind === 'crane' && m.engine.afterTreatment ? 'Optional' : 'Not listed') },
        { label: 'Power', value: stat(hp) },
      ];
  }
}

/** Tractors: published figures of the model and drive on stage. */
function tractorRows(m: TractorModel, drive: DriveType, chapter: ChapterIndex): Row[] {
  const F = figuresOf(m, drive);
  const lift = liftText(m);
  const power: Row = { label: 'Power', value: stat(`${m.engine.powerHp} HP`) };
  switch (chapter) {
    case 1:
      return [{ ...power, accent: true }, { label: 'Weight', value: stat(`${grouped(F.weightKg)} kg`) }, { label: 'Drive', value: stat(DRIVE_LABEL[drive]) }, { label: 'Wheelbase', value: stat(`${grouped(F.wheelbaseMm)} mm`) }];
    case 2:
      return [
        { label: 'Lift circuit load', value: (t) => pct(t.pressurePct), accent: true, sim: SIM_NOTE },
        { label: 'Lift arms', value: (t) => (t.flowDir > 0 ? 'RAISE ▲' : t.flowDir < 0 ? 'LOWER ▼' : 'HOLD ■') },
        lift ? { label: 'Lift capacity', value: stat(lift) } : power,
        ...(F.steering ? [{ label: 'Steering', value: stat(F.steering) }] : []),
      ];
    case 3:
      return [
        { label: 'Linkage', value: (t) => (t.hitchPhase >= 0 ? HITCH_PHASES[t.hitchPhase].label : 'Coupled'), accent: true },
        { label: 'Lift height', value: (t) => pct(t.hitchPct), sim: ENGINE_NOTE },
        { label: 'Lift capacity', value: stat(lift ?? '—') },
        { label: 'PTO', value: (t) => (t.ptoOn ? `${m.pto.rpm} rpm` : HITCH_PHASES[t.hitchPhase]?.label === 'PTO work' ? 'Starting' : 'Off') },
      ];
    case 4: {
      const { withBrakes, withoutBrakes } = F.turningMm;
      const steering = (accent: boolean): Row => ({ label: 'Steering', value: (t) => (Math.abs(t.steerDeg) < 1 ? 'Straight' : t.steerDeg > 0 ? 'Left' : 'Right'), accent });
      const driven: Row = { label: 'Drive', value: stat(DRIVE_LABEL[drive]) };
      // The circle it drives on screen comes first. Without a published one, the steering does.
      const circle = withoutBrakes ?? withBrakes;
      if (!circle) return [steering(true), driven, { label: 'Front tyres', value: stat(F.tyres.front) }, { label: 'Rear tyres', value: stat(F.tyres.rear) }];
      return [
        { label: withoutBrakes ? 'Turning circle' : 'Turning circle, braked', value: stat(metres(circle.l)), accent: true },
        ...(withBrakes && withoutBrakes ? [{ label: 'One wheel braked', value: stat(metres(withBrakes.l)) }] : []),
        steering(false),
        driven,
        ...(m.speed ? [{ label: 'Top speed', value: stat(`${m.speed.max} km/h`), minor: true }] : []),
      ];
    }
    case 5:
      return [{ label: 'Height', value: stat(metres(F.heightMm)), accent: true }, { label: 'Station', value: stat({ open: 'Open seat', canopy: 'Canopy', cabin: 'Cabin, HVAC' }[m.look.station]) }, { label: 'Battery', value: stat(m.electrical.battery.split(', ').slice(0, 2).join(', ')) }];
    default:
      return [];
  }
}

function tractorEngineRows(m: TractorModel, scene: EngineScene): Row[] {
  const e = m.engine;
  const hp: Row = { label: 'Rated power', value: stat(`${e.powerHp} HP`) };
  const torque: Row = e.maxTorqueNm ? { label: 'Max torque', value: stat(`${e.maxTorqueNm} Nm`) } : { label: 'PTO torque', value: stat(m.pto.torqueNm ? `${m.pto.torqueNm} Nm` : '—') };
  switch (scene) {
    case 'power':
      return [
        { ...hp, accent: true },
        e.ratedRpm
          ? { label: 'Engine speed', value: (t) => `${grouped(Math.round((t.engineSpeedPct * e.ratedRpm!) / 5000) * 50)} rpm`, sim: ENGINE_NOTE }
          : { label: 'Engine speed', value: (t) => pct(t.engineSpeedPct), sim: ENGINE_NOTE },
        torque,
        { label: 'Cylinders', value: stat(String(e.cylinders)) },
      ];
    case 'coolant':
      return [
        { label: 'Coolant loop', value: (t) => (t.thermostatPct < 50 ? 'Bypass' : 'Radiator'), accent: true },
        { label: 'Engine heat', value: (t) => pct(t.coolantHeatPct), sim: ENGINE_NOTE },
        { label: 'Thermostat', value: (t) => (t.thermostatPct < 5 ? 'CLOSED' : t.thermostatPct > 95 ? 'OPEN' : `${pct(t.thermostatPct)} open`), sim: ENGINE_NOTE },
        hp,
      ];
    case 'exhaust':
      return [
        { label: 'Breathing', value: stat(e.turbo ? 'Turbo' : 'Natural'), accent: true },
        e.turbo ? { label: 'Turbo speed', value: (t) => pct(t.engineSpeedPct), sim: ENGINE_NOTE } : { label: 'Displacement', value: stat(`${grouped(e.displacementCc)} cc`) },
        torque,
        hp,
      ];
  }
}

const swl: Row = { label: 'SWL (table)', value: (t) => (Number.isNaN(t.swlT) ? (t.supportPct < 98 ? 'on outriggers' : 'off table') : fmt.t(t.swlT)), accent: true };
const turned: Row = { label: 'Slew angle', value: (t) => `${Math.round(t.slewDeg) % 360}°` };

/** FEX 360 on its outriggers: the load table of the slewing duty, with the radius from the ring. */
const slewRows = (chapter: 3 | 4, m: CraneSpec): Row[] => [
  ...(chapter === 4 ? [{ label: 'Articulation', value: (t: Telemetry) => `${deg(t.steerDeg)} / ±${m.steering.articulationDeg}°` }] : [{ label: 'Luff angle', value: (t: Telemetry) => deg(t.luffDeg) }, { label: 'Boom length', value: (t: Telemetry) => m1(t.boomLengthM) }]),
  { label: 'Outriggers', value: (t) => pct(t.supportPct), minor: chapter === 3 },
  { ...turned, accent: chapter === 4 },
  { label: 'Radius', value: (t) => m1(t.radiusM) },
  { ...swl, accent: chapter === 3 },
];

function truckRows(m: TruckCraneSpec, chapter: ChapterIndex): Row[] {
  const luff: Row = { label: 'Derrick angle', value: (t) => deg(t.luffDeg) };
  const length: Row = { label: 'Boom length', value: (t) => m1(t.boomLengthM) };
  switch (chapter) {
    case 1:
      return [{ label: 'Lifting capacity', value: stat(`${m.capacityT} T`), accent: true }, { label: 'Total weight', value: stat(fmt.kg(m.operatingWeightKg)) }, { label: 'Boom', value: stat(`${m.boom.lengthsM[0]} to ${Math.max(...m.boom.lengthsM)} m`) }, { label: 'Power', value: stat(`${m.engine.powerHp} HP`) }];
    case 2:
      return [{ label: 'Lift circuit load', value: (t) => pct(t.pressurePct), accent: true, sim: SIM_NOTE }, { label: 'Derricking cylinder', value: (t) => flow(t.flowDir) }, luff, turned];
    case 3:
      return [luff, length, { label: 'Radius', value: (t) => m1(t.radiusM) }, { label: 'Tip height', value: (t) => m1(t.tipHeightM) }, swl];
    case 4:
      return [{ label: 'Front wheels', value: (t) => deg(t.steerDeg) }, { label: 'Outriggers', value: (t) => pct(t.supportPct) }, { ...turned, accent: true }, { label: 'Top speed', value: stat(`${m.topSpeedKmh} km/h`), minor: true }];
    case 5:
      return [
        { label: 'Hook height', value: (t) => m1(t.hookHeightM) },
        { label: 'Lattice jib', value: () => ({ none: 'Folded', short: `${m.jib.lengthsM[0]} m`, long: `${m.jib.lengthsM[1]} m` })[useExperienceStore.getState().attachments.latticeJib], accent: true },
        { label: 'Offset', value: () => (useExperienceStore.getState().attachments.latticeJib === 'none' ? '—' : `${useExperienceStore.getState().attachments.jibOffset}°`) },
      ];
    default:
      return [];
  }
}

function rowsFor(m: FormaSpec, chapter: ChapterIndex, variantId: string): Row[] {
  if (m.kind === 'compactor') return compactorRows(m, chapter);
  if (m.kind === 'truck') return truckRows(m, chapter);
  if (m.kind === 'crane') {
    if (m.slewing && (chapter === 4 || (chapter === 3 && getBoomVariant(m, variantId).slews))) return slewRows(chapter, m);
    const firstRadius = m.loadCharts[0].points[0].reachM;
    const luff: Row = { label: 'Boom luff', value: (t) => deg(t.luffDeg), sim: m.boom.luffing ? undefined : LUFF_NOTE };
    switch (chapter) {
      case 1:
        return [
          { label: 'Lifting capacity', value: stat(`${m.capacityT} T`), accent: true },
          { label: 'Operating weight', value: stat(fmt.kg(m.operatingWeightKg)) },
          { label: 'Drive', value: stat(m.drive) },
          luff,
        ];
      case 2:
        return [
          { label: 'Lift circuit load', value: (t) => pct(t.pressurePct), accent: true, sim: SIM_NOTE },
          { label: 'Lift cylinders', value: (t) => flow(t.flowDir) },
          luff,
          { label: 'Articulation', value: (t) => deg(t.steerDeg) },
        ];
      case 3:
        return [
          { ...luff, label: 'Luff angle' },
          { label: 'Boom length', value: (t) => m1(t.boomLengthM) },
          // The chart starts here; with the boom fully up the hook hangs closer in than that.
          { label: 'Radius', value: (t) => (t.radiusM < firstRadius ? `< ${firstRadius} m` : m1(t.radiusM)) },
          { label: 'Tip height', value: (t) => m1(t.tipHeightM) },
          { label: 'SWL (chart)', value: (t) => (Number.isNaN(t.swlT) ? 'off chart' : fmt.t(t.swlT)), accent: true },
        ];
      case 4:
        return [
          { label: 'Articulation', value: (t) => `${deg(t.steerDeg)} / ±${m.steering.articulationDeg}°`, accent: true },
          { label: 'Front outriggers', value: (t) => pct(t.supportPct) },
          { label: 'Turning radius', value: stat(`${m.steering.turningRadiusM} m`) },
          m.performance.creepSpeedKmh
            ? { label: 'Top / creep speed', value: stat(`${m.performance.topSpeedKmh} / ${m.performance.creepSpeedKmh} km/h`), minor: true }
            : { label: 'Top speed', value: stat(`${m.performance.topSpeedKmh} km/h`), minor: true },
        ];
      case 5:
        return [
          { label: 'Hook height', value: (t) => m1(t.hookHeightM), accent: true },
          { label: 'SWL (chart)', value: (t) => (Number.isNaN(t.swlT) ? 'off chart' : fmt.t(t.swlT)) },
          { label: 'Fly jib max', value: stat(`${m.chartLimits.flyJibMaxT} T`) },
        ];
      default:
        return [];
    }
  }
  switch (chapter) {
    case 1:
      return [
        { label: 'Operating weight', value: stat(fmt.kg(m.operatingWeightKg)), accent: true },
        { label: 'Max speed', value: stat(`${m.maxSpeedKmh} km/h`) },
        { label: 'Ground clearance', value: stat(`${m.dimensions.groundClearanceM} m`) },
        { label: 'Power', value: stat(m.engines.map((e) => `${e.powerHp} HP`).join(' / ')) },
      ];
    case 2:
      return [
        { label: 'System pressure', value: (t) => `${Math.round(t.pressureBar)} / ${m.hydraulics.reliefPressureBar} bar`, accent: true, sim: SIM_NOTE },
        { label: 'Boom cylinder', value: (t) => flow(t.flowDir) },
        { label: 'Pump flow', value: stat(`${m.hydraulics.mainPumpFlowLpm.join(' / ')} lpm`), minor: true },
        { label: 'Loader pin height', value: (t) => m1(t.loaderPinHeightM) },
      ];
    case 3:
      return [
        { label: 'Phase', value: (t) => (t.digPhase >= 0 ? DIG_PHASES[t.digPhase].label : '—'), accent: true },
        { label: 'Reach (slew centre)', value: (t) => m1(t.tipReachM) },
        { label: 'Teeth elevation', value: (t) => (t.tipElevationM <= -0.005 ? `−${Math.abs(t.tipElevationM).toFixed(2)} m dig` : m1(Math.abs(t.tipElevationM))) },
        { label: 'Loader pin height', value: (t) => m1(t.loaderPinHeightM) },
        { label: 'Slew', value: (t) => deg(t.slewDeg), minor: true },
        { label: 'Dipper', value: (t) => (useExperienceStore.getState().dipper === 'standard' ? 'Standard' : `${pct(t.dipperExtPct)} out`), minor: true },
      ];
    case 4:
      return [
        { label: 'Front steer', value: (t) => deg(t.steerDeg), accent: true },
        { label: 'Stabilizers', value: (t) => pct(t.supportPct) },
        { label: 'King post', value: (t) => `${t.kingPostM.toFixed(2)} / ${m.excavator.kingPostTravelM.toFixed(2)} m` },
        { label: 'Turning radius', value: stat(`${m.steering.turningRadiusWithoutBrakeM} m · ${m.steering.turningRadiusWithBrakeM} m braked`), minor: true },
        { label: 'Transmission', value: stat(`${m.transmission.forwardSpeeds} F / ${m.transmission.reverseSpeeds} R`) },
      ];
    case 5:
      return [
        { label: 'Loader bucket', value: (t) => deg(t.loaderBucketDeg), accent: true },
        { label: 'Cab height', value: stat(`${m.dimensions.cabHeightM} m`) },
      ];
    default:
      return [];
  }
}

/**
 * Live telemetry HUD. React renders the row layout only when the product or
 * chapter changes; the numbers are written straight into the DOM by the ticker.
 */
export function TelemetryHUD() {
  const product = useExperienceStore((s) => s.activeProduct);
  const chapter = useExperienceStore((s) => s.activeChapter);
  const scene = useExperienceStore((s) => s.scene);
  const engine = scene && scene !== 'hydraulics' ? scene : null;
  const gauge = engine ? GAUGES[engine] : null;
  const m = useStageSpec();
  const variantId = useExperienceStore((s) => s.boomVariantId);
  const tractor = tractorModel(useExperienceStore((s) => s.tractor));
  const drive = driveFor(tractor, useExperienceStore((s) => s.drive));
  const rows = useMemo(() => {
    if (m.kind === 'tractor') return engine ? tractorEngineRows(tractor, engine) : tractorRows(tractor, drive, chapter);
    return engine ? engineRows(m, engine) : rowsFor(m, chapter, variantId);
  }, [m, tractor, drive, chapter, engine, variantId]);
  const { label: gaugeLabel } = gauge ?? { label: 'Circuit load' };
  const values = useRef<(HTMLElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);

  useTicker(() => {
    const t = transient.telemetry;
    for (let i = 0; i < rows.length; i++) setText(values.current[i], rows[i].value(t));
    const el = root.current;
    if (el) {
      // Beside the machine it is gone before Chapter 6's white sheet rises underneath it. In
      // the reading layout the sheet passes over it.
      const visible = transient.cf >= -0.02 && (layout.reading || transient.cf < 4.7);
      if (visible !== (el.dataset.on !== undefined)) el.toggleAttribute('data-on', visible);
    }
    if (bar.current) {
      const v = Math.min(1, (gauge ? gauge.value(t) : t.pressurePct) / 100).toFixed(3);
      if (bar.current.style.getPropertyValue('--p') !== v) bar.current.style.setProperty('--p', v);
    }
  });

  return (
    <aside className={`hud ${(m.kind === 'backhoe' || m.kind === 'compactor') && chapter === 3 ? 'hud--narrow' : ''}`} ref={root} data-chapter={chapter} aria-label="Live telemetry">
      <header className="hud__head">
        <span className="hud__dot" />
        <span>{m.kind === 'tractor' ? tractor.name : m.model} live</span>
        <span className="hud__load">
          <span>{gaugeLabel === 'Turbo speed' && m.kind === 'tractor' && !tractor.engine.turbo ? 'Engine speed' : gaugeLabel}</span>
          <em title={gauge ? ENGINE_NOTE : SIM_NOTE}>sim</em>
          <span className="hud__gauge" aria-hidden="true">
            <span className="hud__bar" ref={bar} />
          </span>
        </span>
      </header>
      <dl className="hud__rows">
        {rows.map((r, i) => (
          <div key={`${product}-${chapter}-${engine}-${i}`} className={`hud__row ${r.accent ? 'is-accent' : ''} ${r.minor ? 'is-minor' : ''}`}>
            <dt>
              {r.label}
              {r.sim && <em title={r.sim}>sim</em>}
            </dt>
            <dd ref={(el) => void (values.current[i] = el)}>{r.value(transient.telemetry)}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
