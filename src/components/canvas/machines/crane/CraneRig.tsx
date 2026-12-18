import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3, type Group, type Mesh } from 'three';
import { getBoomVariant, getLoadChart, type CraneSpec } from '../../../../data/machines';
import { boomLength, boomTip, calibrateBoom, FLY_JIB, lookupSWL, lookupTable, sectionExtensions } from '../../../../lib/kinematics';
import { clamp, DEG, dampFactor } from '../../../../lib/tracks';
import { transient, useExperienceStore } from '../../../../store/useExperienceStore';
import { circuitDrive, circuitPressure, globalUniforms, setEngineBay } from '../../../../shaders/uniforms';
import { extra, frameDelta, joint, play } from '../../../../lib/stage';
import { PIVOT } from '../../batch/bakeRig';
import { RigBatch } from '../../batch/RigBatch';
import { arcPoints, geo, plate, type V3 } from '../../parts/geometry';
import { setLivery, useMats } from '../../parts/MachineMaterials';
import { HydraulicCylinder, type CylinderHandle } from '../../parts/HydraulicCylinder';
import { Hose } from '../../parts/Hose';
import { WheelSet } from '../../parts/WheelSet';
import { CanvasDecal, drawBoomLivery, drawReel, drawStencil } from '../../parts/CanvasDecals';
import { along, Bolts, JointPin } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import { ReachRings, type RingsHandle } from '../../effects/ReachRings';
import { WorkingEnvelope, type EnvelopeHandle, type EnvelopeParams } from '../../effects/WorkingEnvelope';
import { groundState } from '../../Ground';
import { craneTracks, type CraneTracks } from './craneChoreography';
import { hasAts } from '../../../../data/engineScenes';
import { EngineBay } from '../../engine/EngineBay';
import { ExhaustPlume } from '../../engine/ExhaustPlume';
import { CraneHookTools, FlyJib } from './CraneAttachments';
import { CraneCab, FrontBody, RearBody, WheelGuard } from './CraneBody';
import { SlewBumper, SlewOutriggers, SlewRing, Superstructure, type OutriggerHandle } from './CraneSlew';
import { craneLayout, type Layout } from './craneLayout';
import { piece } from '../../explorer/piece';

/**
 * The FORMA 4x4 articulated pick-and-carry cranes, FC-15 to FE 300, modelled on the leaflet
 * photos. Bodywork and proportions live in CraneBody.tsx and craneLayout.ts. On the FEX 360
 * everything from the boom tower up stands on a slew ring and turns (CraneSlew.tsx).
 *
 * Hierarchy (each group is a pivot and a drop-in point for a .glb sub-mesh):
 *   root
 *   ├─ rear frame: counterweight, black centre body, hood, engine, rear axle + duals
 *   └─ frontFrame  ← rotation.y = articulation (±40°) about the joint (origin)
 *      ├─ cab (left), black front body, bumper, outrigger jacks
 *      ├─ (upper part, FEX 360 only  ← rotation.y = slew about the ring)
 *      ├─ boom tower + boom  ← rotation.z = luff (−7° … +70°) about the pin UNDER the boom
 *      │   ├─ heel + winch drum (spins with the hoist)
 *      │   └─ section 2 → 3 → (4) ← position.x = extension → head (+ fly jib)
 *      ├─ twin lift cylinders (frame ↔ boom)
 *      ├─ hook block on N rope falls (hangs plumb, swings only on the front page; sheaves spin)
 *      └─ working-envelope projection (Chapter 3)
 */

const UP = new Vector3(0, 1, 0);
const vA = new Vector3();
const vB = new Vector3();
const vD = new Vector3();
const qTmp = new Quaternion();
const tmpExt = [0, 0, 0];
const zs = [1, -1] as const;
/** Capacity on the plates of the boom head, as on the photos; the FE 300 gets the end of its load chart. */
const HEAD_PLATE: Partial<Record<CraneSpec['id'], string>> = { fe250: '0.9T' };

/** One swing of the hook takes 2.5 s, so loops of 5 and 7.5 s close on it. */
const SWING_RATE = (Math.PI * 2) / 2.5;
const TURN = Math.PI * 2;
/** Radii of the slewing load table that are drawn on the ground. */
const RING_RADII = [2.5, 4, 6, 8, 10, 12];

export default function CraneRig({ spec }: { spec: CraneSpec }) {
  const mats = useMats();
  const variantId = useExperienceStore((s) => s.boomVariantId);
  const flyJib = useExperienceStore((s) => s.attachments.flyJib);
  const hookTool = useExperienceStore((s) => s.attachments.hookTool);
  const beacon = useExperienceStore((s) => s.attachments.beacon);
  const ac = useExperienceStore((s) => s.attachments.acCabin);

  const variant = getBoomVariant(spec, variantId);
  const chart = getLoadChart(spec, variant.loadChartId);
  const cal = useMemo(() => calibrateBoom(spec, variant), [spec, variant]);
  const L = useMemo(() => craneLayout(spec, cal), [spec, cal]);
  const tracks = useMemo(() => craneTracks(spec, variant), [spec, variant]);
  const { slew } = L;
  const table = spec.slewing?.table;
  const { kx, ky, kz } = L;
  const k = Math.min(kx, ky);
  const { halfW } = L;

  // Articulated nodes
  const frontFrame = useRef<Group>(null);
  const boom = useRef<Group>(null);
  const sections = useRef<(Group | null)[]>([]);
  const drum = useRef<Group>(null);
  const headSheaves = useRef<Group>(null);
  const boomRope = useRef<Mesh>(null);
  const hook = useRef<Group>(null);
  const blockSheaves = useRef<Group>(null);
  const falls = useRef<Group>(null);
  const pickHooks = useRef<(Group | null)[]>([]);
  const jacks = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const outriggers = useRef<OutriggerHandle>(null);
  const liftCyl = useRef<(CylinderHandle | null)[]>([]);
  const steerCyl = useRef<(CylinderHandle | null)[]>([]);
  const envelope = useRef<EnvelopeHandle>(null);
  const rings = useRef<RingsHandle>(null);

  const pose = useRef({ luff: -7 * DEG, ext: 0, steer: 0, outrigger: 0, slew: 0, rope: 0.9, roll: 0, env: 0, envReveal: 0, rings: 0, first: true });
  const prev = useRef({ luff: -7 * DEG, ext: 0, steer: 0, outrigger: 0, slew: 0, rope: 0.9 });

  useEffect(() => {
    setLivery(spec.id);
    globalUniforms.uBpScanMin.value = L.X(-1.8);
    globalUniforms.uBpScanMax.value = L.nose + 0.6;
    const { halfW: wide, R, arch, innerW } = L.back;
    setEngineBay([L.X(-1.5), L.frameTop, -wide - 0.1], [L.X(0.86), L.Y(2.6), wide + 0.1], R + arch + 0.02, innerW / 2 + 0.02);
  }, [L, spec.id]);

  const envParams = useMemo<EnvelopeParams>(() => {
    const origin = L.pivot.x + cal.reachOffsetM;
    const maxReach = cal.maxLengthM - cal.reachOffsetM + 0.5;
    // The tip runs on an arc about the pin; the boom axis lies a little above it.
    const lead = Math.atan2(cal.axisOffsetM, cal.maxLengthM);
    return {
      pivot: [L.pivot.x, L.pivot.y],
      rMin: Math.hypot(cal.retractedLengthM, cal.axisOffsetM),
      rMax: Math.hypot(cal.maxLengthM, cal.axisOffsetM),
      aMin: cal.luffMinRad + lead,
      aMax: cal.tipRad + lead,
      vLines: chart.points.filter((p) => p.reachM <= maxReach).map((p) => origin + p.reachM),
      hLines: [variant.tipHeightM],
    };
  }, [L, cal, chart, variant]);
  const envOrigin = useMemo(() => [L.pivot.x - 1.6, -0.6] as const, [L]);
  const envSize = useMemo(() => [cal.maxLengthM + 3.6, variant.tipHeightM + 2.4] as const, [cal, variant]);

  // Rope fall layout across the sheave pack.
  const fallOffsets = useMemo(
    () => Array.from({ length: L.falls }, (_, i) => ({ x: (i % 2 ? 0.07 : -0.07) * L.hookScale, z: (i - (L.falls - 1) / 2) * 0.045 * L.hookScale })),
    [L],
  );
  const drumR = 0.17 * k;
  const heel = L.winch;

  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const p = pose.current;
    const pv = prev.current;
    const cf = transient.cf;
    const snap = transient.snapThisFrame || p.first;
    p.first = false;
    const kd = snap ? 1 : dampFactor(5.5, dt);
    const now = (name: keyof CraneTracks) => joint(name, tracks[name], cf);

    p.luff += (now('luff') * DEG - p.luff) * kd;
    p.ext += (now('ext') - p.ext) * kd;
    p.steer += (now('steer') * DEG - p.steer) * kd;
    p.outrigger += (now('outrigger') - p.outrigger) * kd;
    if (slew) {
      p.rings += (now('rings') - p.rings) * kd;
      // The shorter way round: a jump through the page never winds the boom back through its turns.
      const goal = now('slew') * DEG;
      const way = ((((goal - p.slew) % TURN) + 1.5 * TURN) % TURN) - 0.5 * TURN;
      p.slew += snap ? goal - p.slew : way * kd;
    }
    p.roll += (now('roll') - p.roll) * kd;
    p.env += (now('envelope') - p.env) * kd;
    p.envReveal += (now('envelopeReveal') - p.envReveal) * kd;

    // ── boom geometry (same model as the HUD) ─────────────────────────────
    const Lb = boomLength(cal, p.ext);
    const c = Math.cos(p.luff);
    const sn = Math.sin(p.luff);
    const [boomX, boomY] = boomTip(cal, p.luff, Lb);
    let tipX = L.pivot.x + boomX;
    let tipY = L.pivot.y + boomY;
    if (flyJib) {
      tipX += FLY_JIB.lengthM * Math.cos(p.luff + FLY_JIB.offsetRad);
      tipY += FLY_JIB.lengthM * Math.sin(p.luff + FLY_JIB.offsetRad);
    }
    const toolDrop = hookTool === 'none' ? 0 : 1.3;
    const ropeT = Math.min(now('rope'), tipY - 1.4 * L.hookScale - toolDrop);
    p.rope += (Math.max(ropeT, 0.45) - p.rope) * kd;
    groundState.opacity = 1;

    // ── apply transforms ─────────────────────────────────────────────────
    if (frontFrame.current) frontFrame.current.rotation.y = p.steer;
    if (upper.current) upper.current.rotation.y = p.slew;
    if (boom.current) boom.current.rotation.z = p.luff;
    sectionExtensions(cal, p.ext, tmpExt);
    for (let i = 0; i < sections.current.length; i++) {
      const g = sections.current[i];
      if (g) g.position.x = tmpExt[i] ?? 0;
    }
    // Boom pick-point hooks hang plumb.
    pickHooks.current.forEach((g) => g && (g.rotation.z = -p.luff));

    // Hoist: rope stored on the drum shrinks as the hook pays out / boom extends.
    const payout = p.rope * L.falls + Lb;
    if (drum.current) drum.current.rotation.z = -payout / drumR;
    if (headSheaves.current) headSheaves.current.rotation.z = -p.rope / (0.2 * k);
    if (blockSheaves.current) blockSheaves.current.rotation.z = p.rope / (0.16 * L.hookScale);

    // Rope over the boom: drum top → head sheave top (boom space).
    const br = boomRope.current;
    if (br) {
      // Winch on the boom; on a turning upper part it stands still while the boom rises.
      if (slew) vA.set(heel.x * c + heel.y * sn, heel.y * c - heel.x * sn - cal.axisOffsetM, 0);
      else vA.set(heel.x, heel.y + drumR, 0);
      vB.set(Lb, 0.24 * k, 0);
      vD.subVectors(vB, vA);
      const len = vD.length();
      br.position.copy(vA);
      br.quaternion.copy(qTmp.setFromUnitVectors(UP, vD.normalize()));
      br.scale.y = len;
    }

    // Outrigger jacks drop straight out of the bumper ends.
    if (jacks.current) jacks.current.position.y = -(L.bumper.y0 - 0.1) * clamp(p.outrigger, 0, 1);
    outriggers.current?.set(p.outrigger);

    // Lift cylinders (front-frame space).
    const rx = L.pivot.x + L.liftRod[0] * c - L.liftRod[1] * sn;
    const ry = L.pivot.y + L.liftRod[0] * sn + L.liftRod[1] * c;
    liftCyl.current.forEach((h, i) => {
      const z = L.pivot.z + (i === 0 ? 1 : -1) * L.liftZ;
      h?.set(vA.set(L.liftBase[0], L.liftBase[1], z), vB.set(rx, ry, z));
    });

    // Steering cylinders across the articulation joint.
    const cs = Math.cos(p.steer);
    const ss = Math.sin(p.steer);
    steerCyl.current.forEach((h, i) => {
      const z = (i === 0 ? 1 : -1) * 0.5 * kz;
      const fx = 0.42 * kx;
      const y = L.Y(0.78);
      h?.set(vA.set(-0.42 * kx, y, z), vB.set(fx * cs + z * ss, y, -fx * ss + z * cs));
    });

    // Hook block hangs on N falls, plumb or swinging about the boom head.
    const swing = extra('sway') * DEG * Math.sin(play.time * SWING_RATE);
    const hookX = tipX + p.rope * Math.sin(swing);
    const hookTopY = tipY - p.rope * Math.cos(swing);
    if (hook.current) {
      hook.current.position.set(hookX, hookTopY, L.pivot.z);
      hook.current.rotation.z = swing;
    }
    if (falls.current) {
      falls.current.position.set(hookX, hookTopY, L.pivot.z);
      falls.current.rotation.z = swing;
      falls.current.scale.y = Math.max(p.rope, 0.01);
    }

    // ── actuator velocities → hydraulic circuits ─────────────────────────
    const inv = snap ? 0 : 1 / Math.max(dt, 1e-3);
    const vLuff = clamp(((p.luff - pv.luff) * inv) / (35 * DEG), -1, 1);
    const vExt = clamp(((p.ext - pv.ext) * inv) / 0.5, -1, 1);
    const vSteer = clamp(((p.steer - pv.steer) * inv) / (70 * DEG), -1, 1);
    const vOut = clamp(((p.outrigger - pv.outrigger) * inv) / 1.2, -1, 1);
    const vRope = clamp(((p.rope - pv.rope) * inv) / 1.5, -1, 1);
    const vSlew = clamp(((p.slew - pv.slew) * inv) / (80 * DEG), -1, 1);
    circuitDrive.lift.velocity = vLuff;
    circuitDrive.lift.load = 0.22 + 0.45 * (Lb / cal.maxLengthM) * Math.max(c, 0);
    circuitDrive.extension.velocity = vExt;
    circuitDrive.extension.load = 0.15;
    circuitDrive.steering.velocity = vSteer;
    circuitDrive.steering.load = 0.08;
    circuitDrive.support.velocity = vOut;
    circuitDrive.support.load = 0.05 + 0.2 * p.outrigger;
    circuitDrive.hoist.velocity = vRope;
    circuitDrive.hoist.load = 0.12;
    circuitDrive.slew.velocity = vSlew;
    circuitDrive.slew.load = slew ? 0.06 : 0;
    circuitDrive.supply.velocity = Math.max(Math.abs(vLuff), Math.abs(vExt), Math.abs(vSteer), Math.abs(vOut), Math.abs(vRope), Math.abs(vSlew));
    circuitDrive.supply.load = 0.25;
    pv.luff = p.luff;
    pv.ext = p.ext;
    pv.steer = p.steer;
    pv.outrigger = p.outrigger;
    pv.slew = p.slew;
    pv.rope = p.rope;

    // ── telemetry ─────────────────────────────────────────────────────────
    // From the front axle while it carries a load, from the slewing centre on its outriggers.
    const onRing = slew !== null && table !== undefined && (variant.slews === true ? cf < 4.04 : cf >= 3 && cf < 4.04);
    const radius = Math.max(0, onRing ? tipX - slew.x : tipX - L.pivot.x - cal.reachOffsetM);
    const read = onRing ? lookupTable(table, Lb, radius, flyJib) : { ...lookupSWL(chart, radius, flyJib), col: -1 };
    const swl = onRing && p.outrigger < 0.98 ? { capacityT: Number.NaN, row: -1, col: read.col } : read;
    const t = transient.telemetry;
    t.luffDeg = p.luff / DEG;
    t.boomLengthM = Lb;
    t.radiusM = radius;
    t.tipHeightM = tipY + cal.headTopM;
    t.slewDeg = (((p.slew / DEG) % 360) + 360) % 360;
    t.swlCol = swl.col;
    t.hookHeightM = hookTopY - 0.9 * L.hookScale;
    t.swlT = flyJib ? Math.min(swl.capacityT, spec.chartLimits.flyJibMaxT) : swl.capacityT;
    t.swlRow = swl.row;
    t.steerDeg = p.steer / DEG;
    t.supportPct = p.outrigger * 100;
    t.pressurePct = circuitPressure('lift') * 100;
    t.flowDir = Math.abs(vLuff) < 0.03 ? 0 : Math.sign(vLuff);

    if (slew) rings.current?.set(p.rings, tipX - slew.x, p.slew);
    envelope.current?.update({
      rCur: Math.hypot(boomX, boomY),
      aCur: Math.atan2(boomY, boomX),
      tipU: tipX,
      tipV: tipY,
      reveal: p.envReveal,
      opacity: p.env,
      activeVLine: swl.row,
    });
  });

  const getRoll = () => pose.current.roll;
  const { X, Y } = L;
  const inner = cal.sections - 1;
  const lRet = cal.retractedLengthM;
  // Retracted, every section still shows a short black length, as on the real boom.
  const step = 0.32 * kx;
  const secEnd = (i: number) => lRet - (inner - 1 - i) * step;
  const baseEnd = lRet - inner * step - 0.36 * kx;
  const secLen = (i: number) => lRet - 0.55 - 0.12 * i;
  const secH = (i: number) => L.boomH - 0.07 * (i + 1);
  const secW = (i: number) => L.boomW - 0.06 * (i + 1);
  const marks = chart.points.slice(0, 4).map((pt) => `${pt.capacityT}T`);
  // Lettering of the FE cranes: the model without its space, as on their photos.
  const lettering = spec.id === 'fex360' ? 'FEX360°' : spec.model.replace(/^FE /, 'FE');
  const headPlate = HEAD_PLATE[spec.id] ?? (spec.id === 'fe300' ? `${chart.points[chart.points.length - 1].capacityT}T` : '0.8T');
  /** How far the base section reaches behind the pin. */
  const heelX = slew ? 0.16 : 0.84 * kx;
  const livery = { from: slew ? 3.2 : 1.72 * kx, to: baseEnd - 0.32 * kx };
  const liveryW = livery.to - livery.from;

  const renderSection = (i: number): ReactNode => {
    const x = secEnd(i);
    const h = secH(i);
    const w = secW(i);
    return (
      <group ref={(el) => void (sections.current[i] = el)} userData={PIVOT}>
        <mesh geometry={geo.box(secLen(i), h, w, 0.03)} material={mats.blackGloss} position={[x - secLen(i) / 2, 0, 0]} />
        {/* end collar: stiffened frame, wear-pad housings on the sides, lug below */}
        <mesh geometry={geo.box(0.1, h + 0.08, w + 0.08, 0.016)} material={mats.graphite} position={[x - 0.05, 0, 0]} />
        <mesh geometry={geo.box(0.03, h + 0.13, w + 0.13, 0.01)} material={mats.blackGloss} position={[x - 0.12, 0, 0]} />
        {zs.map((s) => (
          <group key={s} position={[0, 0, s * (w / 2 + 0.04)]}>
            <mesh geometry={plate([[x - 0.24, -h * 0.3, 0.03], [x - 0.02, -h * 0.36, 0.03], [x - 0.02, h * 0.36, 0.03], [x - 0.24, h * 0.3, 0.03]], 0.07, { bevel: 0.014 })} material={mats.blackGloss} />
            <Bolts at={along([x - 0.06, -h * 0.26, s * 0.036], [x - 0.06, h * 0.26, s * 0.036], 4)} radius={0.012} />
          </group>
        ))}
        <mesh geometry={plate([...arcPoints(x - 0.08, -h / 2 - 0.12, 0.055, 180, 360, 8), [x - 0.0, -h / 2], [x - 0.16, -h / 2]], 0.07, { bevel: 0.01, holes: [arcPoints(x - 0.08, -h / 2 - 0.12, 0.022, 0, 360, 12)] })} material={mats.blackGloss} />
        {/* hose and rope roller on top, tallest on the first section */}
        {zs.map((s) => (
          <mesh key={`rb${s}`} geometry={plate([[x - 0.2, h / 2], [x - 0.02, h / 2], [x - 0.05, h / 2 + (i ? 0.1 : 0.24), 0.03], [x - 0.17, h / 2 + (i ? 0.1 : 0.24), 0.03]], 0.02, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, s * 0.07]} />
        ))}
        <mesh geometry={geo.cylZ(i ? 0.035 : 0.085, 0.1, 28)} material={mats.graphite} position={[x - 0.11, h / 2 + (i ? 0.08 : 0.17), 0]} />
        {i + 1 < inner ? renderSection(i + 1) : <BoomHead L={L} sectionH={h} sectionW={w} lRet={lRet} flyJib={flyJib} sheaves={headSheaves} plateText={headPlate} />}
      </group>
    );
  };

  /** The winch: drum (spins with the hoist), side frames, motor and guard. */
  const winch = (at: [number, number, number]) => (
    <group position={at}>
      <group ref={drum} userData={PIVOT}>
        <mesh geometry={geo.cylZ(drumR, L.boomW + 0.08, 36)} material={mats.graphite} />
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} geometry={geo.torus(drumR + 0.002, 0.012)} material={mats.steel} position={[0, 0, (i - 4) * 0.045]} />
        ))}
        <mesh geometry={geo.box(drumR * 1.5, 0.03, 0.03, 0)} material={mats.steel} position={[0, 0, L.boomW / 2 + 0.06]} />
      </group>
      {zs.map((s) => (
        <group key={`fl${s}`} position={[0, 0, s * (L.boomW / 2 + 0.07)]}>
          <mesh geometry={plate([...arcPoints(0, 0, drumR * 1.28, 30, 200, 12), [-0.06 * kx, -0.3 * ky, 0.03], [0.3 * kx, -0.2 * ky, 0.03]], 0.03, { bevel: 0.008 })} material={mats.blackGloss} />
          <Bolts at={[0, 1, 2, 3, 4, 5].map((i): V3 => [Math.cos(i * 1.047) * drumR * 0.8, Math.sin(i * 1.047) * drumR * 0.8, s * 0.017])} radius={0.011} />
        </group>
      ))}
      <mesh geometry={geo.cylZ(drumR * 0.55, 0.2, 28)} material={mats.graphite} position={[0, 0, -(L.boomW / 2 + 0.18)]} />
      <mesh geometry={geo.box(0.12, 0.14, 0.12, 0.02)} material={mats.graphite} position={[0.04, -0.05, -(L.boomW / 2 + 0.26)]} />
      <Strut from={[-0.1, drumR + 0.07, -(L.boomW / 2 + 0.07)]} to={[-0.1, drumR + 0.07, L.boomW / 2 + 0.07]} radius={0.02} material={mats.trim} />
      <Strut from={[0.12, drumR + 0.05, -(L.boomW / 2 + 0.07)]} to={[0.12, drumR + 0.05, L.boomW / 2 + 0.07]} radius={0.014} material={mats.trim} />
    </group>
  );
  /** Stands on the frame, or on the slew ring and turns with it. Coordinates are those of the frame. */
  const onRing = (children: ReactNode) =>
    slew ? (
      <group ref={upper} userData={PIVOT} position={[slew.x, 0, 0]}>
        <group position={[-slew.x, 0, 0]}>{children}</group>
      </group>
    ) : (
      children
    );

  const B = L.bumper;
  const fy = L.frameTop;
  const tower = L.at([[2.04, 2.36, 0.04], [2.49, 2.36, 0.04], [2.62, 1.6, 0.1], [2.74, 0.9], [2.3, 0.9]]);

  return (
    <>
    {slew && <ReachRings ref={rings} x={slew.x} radii={RING_RADII} />}
    <ExhaustPlume origin={[L.stack.base[0] - 0.2, L.stack.base[1] + L.stack.height + 0.1, L.stack.base[2]]} direction={[-1, 0.35, 0]} />
    <RigBatch>
      {/* ═════════════ REAR FRAME ═════════════ */}
      <group userData={piece('chassis:rear')}>
        <RearBody L={L.back} fourByFour={spec.id.startsWith('fe')} />
        <EngineBay position={[L.engine.x, L.engine.y, 0]} scale={L.engine.scale} facing={-1} stack={{ ...L.stack, bend: -1 }} airCleaner={L.airCleaner} ats={hasAts(spec)} />
        {zs.map((s) => (
          <WheelGuard key={s} side={s} x0={X(-0.8)} x1={X(0.82)} y={Y(0.74)} z={L.back.halfW} />
        ))}
        {/* rear axle, diff, leaf springs */}
        <group userData={piece('axles:rear')}>
          <mesh geometry={geo.box(0.24, 0.22, L.back.track + 0.1, 0.05)} material={mats.graphite} position={[L.rearAxle, L.back.R, 0]} />
          <mesh geometry={geo.sphere(0.21, 24)} material={mats.graphite} position={[L.rearAxle, L.back.R, 0]} />
          {zs.map((s) => (
            <group key={`ls${s}`} position={[L.rearAxle, L.back.R + 0.2, s * 0.5 * L.back.kz]}>
              {[0, 1, 2].map((j) => (
                <mesh key={j} geometry={geo.box(1.15 - j * 0.22, 0.035, 0.09, 0.01)} material={mats.steel} position={[0, j * 0.04, 0]} />
              ))}
            </group>
          ))}
        </group>
        <group userData={piece('wheels:rear')}>
          <WheelSet wheels={L.rearWheels} diameter={L.back.tyre.diameterM} width={L.back.tyre.widthM} getRoll={getRoll} />
        </group>

        <group userData={piece('steering:articulation')}>
          {/* articulation joint: yokes on both frames and the pin */}
          {[0.5, 1.2].map((y) => (
            <mesh key={y} geometry={plate([[X(1.4), -0.3], [0.04, -0.16], ...arcPoints(0, 0, 0.17, -80, 80, 8), [0.04, 0.16], [X(1.4), 0.3]], 0.07, { bevel: 0.012 })} material={mats.graphite} position={[0, Y(y), 0]} rotation={[Math.PI / 2, 0, 0]} />
          ))}
          <mesh geometry={geo.cylY0(0.085, Y(0.98), 28)} material={mats.graphite} position={[0, Y(0.36), 0]} />
          <mesh geometry={geo.cylY0(0.05, 0.03, 6)} material={mats.steel} position={[0, Y(1.34), 0]} />
          {[0, 1].map((i) => (
            <HydraulicCylinder key={i} ref={(h) => void (steerCyl.current[i] = h)} radius={0.055 * k} barrelLength={L.steer.barrelLength} rodLength={L.steer.rodLength} circuit="steering" />
          ))}
          <Hose circuit="supply" radius={0.028} points={[[L.engine.x + 0.5, fy + 0.2, -0.3], [X(1.1), Y(1.2), -0.3], [-0.2, Y(1.28), -0.12], [0, Y(1.36), 0]]} />
          {zs.map((s) => (
            <Hose key={`sh${s}`} circuit="steering" radius={0.018} points={[[0, Y(1.3), 0], [-0.16, Y(1.1), s * 0.24], [-0.42 * kx, Y(0.84), s * 0.46 * kz]]} />
          ))}
        </group>
      </group>

      {/* ═════════════ FRONT FRAME (articulates) ═════════════ */}
      <group ref={frontFrame} userData={{ ...PIVOT, piece: 'chassis:front' }}>
        <FrontBody L={L} bumper={!slew} foot={/^(fc|fe250)/.test(spec.id)} />
        {/* the FEX 360 has wheel guards at the rear only */}
        {!slew && zs.map((s) => (
          <WheelGuard key={s} side={s} x0={X(3.52)} x1={X(5.08)} y={Y(0.55)} z={halfW} />
        ))}
        {[0.62, 1.08].map((y) => (
          <mesh key={y} geometry={plate([[X(2.35), -0.3], [-0.04, -0.15], ...arcPoints(0, 0, 0.16, 260, 100, 8), [-0.04, 0.15], [X(2.35), 0.3]], 0.07, { bevel: 0.012 })} material={mats.graphite} position={[0, Y(y), 0]} rotation={[Math.PI / 2, 0, 0]} />
        ))}
        {/* front axle and diff */}
        <group userData={piece('axles:front')}>
          <mesh geometry={geo.box(0.26, 0.24, L.track + 0.1, 0.05)} material={mats.graphite} position={[L.frontAxle, L.R, 0]} />
          <mesh geometry={geo.sphere(0.22, 24)} material={mats.graphite} position={[L.frontAxle, L.R, 0]} />
        </group>
        <group userData={piece('wheels:front')}>
          <WheelSet wheels={L.frontWheels} diameter={L.tyre.diameterM} width={L.tyre.widthM} getRoll={getRoll} />
        </group>

        {slew && spec.slewing ? (
          <>
            <group userData={piece('slewing:ring')}>
              <SlewRing slew={slew} />
            </group>
            <SlewBumper L={L} />
            <SlewOutriggers ref={outriggers} L={L} base={spec.slewing.baseM} />
          </>
        ) : (
          <>
            {/* outriggers: housings under the bumper ends, jacks drop straight down */}
            {zs.map((s) => (
              <mesh key={s} geometry={geo.box(0.19, 0.5 * ky, 0.2, 0.02)} material={mats.graphite} position={[(B.x0 + B.x1) / 2 - 0.1, B.y0 + 0.2 * ky, s * (halfW - 0.2)]} />
            ))}
            <group ref={jacks} userData={PIVOT}>
              {zs.map((s) => (
                <group key={s} position={[(B.x0 + B.x1) / 2 - 0.1, B.y0, s * (halfW - 0.2)]}>
                  <mesh geometry={geo.box(0.12, 0.56, 0.12, 0.015)} material={mats.steel} position={[0, 0.25, 0]} />
                  <mesh geometry={plate([[-0.17, -0.1, 0.01], [0.17, -0.1, 0.01], [0.12, -0.045, 0.01], [-0.12, -0.045, 0.01]], 0.3, { bevel: 0.008 })} material={mats.graphite} />
                </group>
              ))}
            </group>
          </>
        )}

        <group userData={piece('cabin:cab')}>
          <CraneCab L={L} beacon={beacon} ac={ac} look={spec.slewing ? 'orange' : /^fe(150|210|300)$/.test(spec.id) ? 'grey' : 'plain'} />
        </group>

        {/* control valve block (right of the tower) */}
        <group position={[X(2.95), Y(1.46), -0.72 * kz]} userData={piece('hydraulics:valve')}>
          <mesh geometry={geo.box(0.46 * k, 0.2, 0.24, 0.02)} material={mats.graphite} />
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} geometry={geo.cylY0(0.013, 0.16, 10)} material={mats.steel} position={[(-0.18 + i * 0.09) * k, 0.08, -0.05]} />
          ))}
        </group>

        {/* boom tower: two leaning cheeks, front and rear plate */}
        {!slew && (
          <>
            {zs.map((s) => (
              <mesh key={`tw${s}`} geometry={plate(tower, 0.07, { bevel: 0.014 })} material={mats.paint} position={[0, 0, L.pivot.z + s * 0.31 * kz]} />
            ))}
            <mesh geometry={plate(L.at([[2.08, 2.1], [2.14, 2.1], [2.38, 0.95], [2.32, 0.95]]), 0.56 * kz, { bevel: 0.005 })} material={mats.paint} position={[0, 0, L.pivot.z]} />
            <mesh geometry={plate(L.at([[2.5, 1.9], [2.55, 1.9], [2.7, 1.05], [2.65, 1.05]]), 0.56 * kz, { bevel: 0.005 })} material={mats.paint} position={[0, 0, L.pivot.z]} />
            <JointPin position={[L.pivot.x, L.pivot.y, L.pivot.z]} width={0.76 * kz} radius={0.07 * k} />
          </>
        )}

        <group userData={piece('hydraulics:lines')}>
          {/* hydraulic lines: joint → valve → lift cylinders / boom pivot axis / outriggers */}
          <Hose circuit="supply" radius={0.026} points={[[0, Y(1.36), 0], [X(2.2), Y(1.44), -0.5 * kz], [X(2.78), Y(1.46), -0.72 * kz]]} />
          <Hose circuit="steering" radius={0.018} points={[[X(2.78), Y(1.42), -0.66 * kz], [X(2.2), Y(1.36), -0.3 * kz], [0, Y(1.3), 0]]} />
          {slew ? (
            // To the swivel in the middle of the ring; the upper part takes the oil on from there.
            <>
              <Hose circuit="supply" radius={0.026} points={[[X(2.95), Y(1.56), -0.62 * kz], [slew.x, Y(1.5), -0.3], [slew.x, slew.ringTop + 0.1, 0]]} />
              <Hose circuit="slew" radius={0.022} points={[[X(3.0), Y(1.5), -0.74 * kz], [slew.x + 0.36, slew.ringY + 0.3, -0.66], [slew.x + 0.5, slew.ringY + 0.44, -0.46]]} />
            </>
          ) : (
            <>
              {zs.map((s) => (
                <Hose key={`lh${s}`} circuit="lift" radius={0.024} points={[[X(2.95), Y(1.38), -0.62 * kz], [X(2.6), Y(1.0), L.pivot.z + s * 0.2 * kz], [L.liftBase[0] + 0.05, L.liftBase[1] + 0.06, L.pivot.z + s * L.liftZ]]} />
              ))}
              <Hose circuit="extension" radius={0.02} points={[[X(2.95), Y(1.56), -0.72 * kz], [X(2.6), L.pivot.y - 0.45, L.pivot.z - 0.38 * kz], [L.pivot.x, L.pivot.y, L.pivot.z - 0.3 * kz]]} />
              <Hose circuit="hoist" radius={0.02} points={[[X(2.8), Y(1.56), -0.66 * kz], [X(2.1), L.pivot.y - 0.6, L.pivot.z + 0.2 * kz], [L.pivot.x, L.pivot.y, L.pivot.z + 0.3 * kz]]} />
            </>
          )}
          <Hose circuit="support" radius={0.018} points={[[X(3.1), Y(1.4), -0.6 * kz], [X(4.0), Y(1.0), -0.4 * kz], [B.x0 - 0.06, B.y0 + 0.3 * ky, 0]]} />
          {zs.map((s) => (
            <Hose key={`oh${s}`} circuit="support" radius={0.016} points={[[B.x0 - 0.06, B.y0 + 0.3 * ky, 0], [B.x0 - 0.05, B.y0 + 0.34 * ky, s * 0.6 * kz], [B.x0 - 0.02, B.y0 + 0.4 * ky, s * (halfW - 0.2)]]} />
          ))}
        </group>

        {onRing(
          <>
            {slew && (
              <>
                <group userData={piece('slewing:upper')}>
                  <Superstructure L={L} />
                </group>
                <group userData={piece('hydraulics:upper')}>
                  {zs.map((s) => (
                    <Hose key={`ul${s}`} circuit="lift" radius={0.024} points={[[slew.x, slew.ringTop + 0.1, 0], [slew.x - 0.1, 2.0, s * 0.2], [L.liftBase[0], L.liftBase[1] - 0.04, s * (L.liftZ - 0.06)]]} />
                  ))}
                  <Hose circuit="extension" radius={0.02} points={[[slew.x, slew.ringTop + 0.1, 0], [slew.x - 0.4, 2.4, -0.2], [L.pivot.x, L.pivot.y, -0.3 * kz]]} />
                  <Hose circuit="hoist" radius={0.02} points={[[slew.x, slew.ringTop + 0.1, 0], [slew.x - 0.5, 2.5, 0.16], [L.pivot.x - 0.2, 3.0, 0.2], [L.pivot.x + heel.x + 0.16, L.pivot.y + heel.y - 0.1, 0.3]]} />
                </group>
                <group userData={piece('hoist:winch')}>{winch([L.pivot.x + heel.x, L.pivot.y + heel.y, 0])}</group>
              </>
            )}
            <group userData={piece('hydraulics:lift-cylinders')}>
              {/* twin painted lift cylinders */}
              {[0, 1].map((i) => (
                <HydraulicCylinder key={i} ref={(h) => void (liftCyl.current[i] = h)} radius={0.1 * k} barrelLength={L.lift.barrelLength} rodLength={L.lift.rodLength} circuit="lift" barrel="paint" />
              ))}
            </group>

            {/* ── BOOM: the pin is below it, so everything sits `axisOffsetM` higher ── */}
            <group ref={boom} userData={{ ...PIVOT, piece: 'boom:boom' }} position={[L.pivot.x, L.pivot.y, L.pivot.z]}>
              {!slew && (
                <>
                  {/* heel: the wedge that rides on the pin */}
                  <mesh
                    geometry={plate([[-0.8 * kx, 0.2 * ky, 0.03], [-0.16 * kx, -0.02, 0.06], ...arcPoints(0, 0, 0.12 * k, 200, 340, 8), [0.2 * kx, -0.01, 0.05], [1.3 * kx, 0.17 * ky, 0.05], [1.3 * kx, 0.4 * ky, 0.03], [-0.8 * kx, 0.4 * ky, 0.03]], L.boomW + 0.07, { bevel: 0.016 })}
                    material={mats.paint}
                  />
                  {zs.map((s) => (
                    <group key={s} position={[0, 0, s * (L.boomW / 2 + 0.036)]}>
                      <Bolts material={mats.paint} at={along([-0.4 * kx, 0.32 * ky, 0], [0.8 * kx, 0.3 * ky, 0], 5)} radius={0.026} />
                      <mesh geometry={plate([[0.5 * kx, 0.06 * ky], [1.24 * kx, 0.18 * ky], [1.24 * kx, 0.6 * ky], [1.16 * kx, 0.6 * ky], [0.5 * kx, 0.12 * ky]], 0.012, { bevel: 0.003 })} material={mats.paint} position={[0, 0, -s * 0.03]} />
                    </group>
                  ))}
                </>
              )}
              <JointPin position={[L.liftRod[0], L.liftRod[1], 0]} width={L.liftZ * 2 + 0.2} radius={0.05 * k} />
              {zs.map((s) =>
                slew ? (
                  // Lug on the side of the boom, up to its top edge
                  <mesh key={`lg${s}`} geometry={plate([...arcPoints(L.liftRod[0], L.liftRod[1], 0.11, 200, 340, 8), [L.liftRod[0] + 0.24, 0.12, 0.04], [L.liftRod[0] - 0.24, 0.12, 0.04]], 0.05, { bevel: 0.01 })} material={mats.paint} position={[0, 0, s * (L.boomW / 2 + 0.05)]} />
                ) : (
                  <mesh key={`lg${s}`} geometry={plate([...arcPoints(L.liftRod[0], L.liftRod[1], 0.1 * k, 180, 360, 8), [L.liftRod[0] + 0.2, L.liftRod[1] + 0.12 * ky], [L.liftRod[0] - 0.2, L.liftRod[1] + 0.12 * ky]], 0.05, { bevel: 0.01 })} material={mats.paint} position={[0, 0, s * (L.liftZ + 0.07)]} />
                ),
              )}
              {slew && <JointPin position={[0, 0, 0]} width={0.74} radius={0.07} />}

              <group position={[0, cal.axisOffsetM, 0]}>
                {/* base section and the flange at its mouth */}
                <mesh geometry={geo.box(baseEnd + heelX, L.boomH, L.boomW, 0.04)} material={mats.paint} position={[(baseEnd - heelX) / 2, 0, 0]} />
                <mesh geometry={geo.box(0.2 * kx, L.boomH + 0.1 * ky, L.boomW + 0.1 * kz, 0.025)} material={mats.paint} position={[baseEnd - 0.1 * kx, 0, 0]} />
                <mesh geometry={geo.box(0.03, L.boomH + 0.17 * ky, L.boomW + 0.16 * kz, 0.01)} material={mats.paint} position={[baseEnd - 0.2 * kx, 0, 0]} />
                {zs.map((s) => (
                  <group key={`bb${s}`}>
                    <Bolts at={along([baseEnd - 0.09 * kx, -0.2 * ky, s * (L.boomW / 2 + 0.051 * kz)], [baseEnd - 0.09 * kx, 0.2 * ky, s * (L.boomW / 2 + 0.051 * kz)], 5)} radius={0.013} />
                    {/* weld studs along the top edge, reflector near the heel */}
                    <Bolts material={mats.paint} at={along([slew ? 1.5 : -0.55 * kx, 0.14 * ky, s * (L.boomW / 2)], [slew ? 2.2 : 1.5 * kx, 0.14 * ky, s * (L.boomW / 2)], slew ? 4 : 7)} radius={0.02} />
                    <mesh geometry={geo.box(0.075, 0.06, 0.006, 0.003)} material={mats.reflector} position={[slew ? 1.62 : 0.02 * kx, slew ? 0.02 : 0.16 * ky, s * (L.boomW / 2 + 0.002)]} />
                    <group position={[(livery.from + livery.to) / 2, 0, s * (L.boomW / 2 + 0.003)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
                      <CanvasDecal id={`boom-${lettering}-${marks.join()}-${s}`} width={liveryW} height={L.boomH * 0.94} px={2048} draw={drawBoomLivery(lettering, marks, s < 0, !!slew)} />
                    </group>
                  </group>
                ))}
                {/* chain and grab eyes on top */}
                {[0.02, 0.5, 0.82].map((f) => (
                  <mesh key={f} geometry={geo.torus(0.035, 0.01)} material={mats.paint} position={[baseEnd * f, L.boomH / 2 + 0.03, 0]} />
                ))}
                <Strut from={[baseEnd * 0.74, L.boomH / 2 + 0.025, 0.06]} to={[baseEnd - 0.24, L.boomH / 2 + 0.05, 0.02]} radius={0.018} material={mats.paint} />
                {/* hose reel with the logo (left side) */}
                <group position={[slew ? livery.from - 0.16 : livery.from + liveryW * 0.36, 0, L.boomW / 2]}>
                  <mesh geometry={geo.cylZ(0.125 * k, 0.15, 40)} material={mats.blackGloss} position={[0, 0, 0.085]} />
                  <mesh geometry={geo.cylZ(0.14 * k, 0.02, 40)} material={mats.graphite} position={[0, 0, 0.02]} />
                  <mesh geometry={geo.cylZ(0.14 * k, 0.02, 40)} material={mats.graphite} position={[0, 0, 0.15]} />
                  <group position={[0, 0, 0.162]}>
                    <CanvasDecal id="reel" width={0.25 * k} height={0.25 * k} px={512} draw={drawReel} />
                  </group>
                </group>

                {/* winch on the raised heel: drum (spins with the hoist), side frames, motor, guard */}
                {!slew && (
                  <>
                    <mesh geometry={plate([[-0.84 * kx, -0.1 * ky], [-0.4 * kx, 0.1 * ky], [-0.42 * kx, L.boomH / 2 + 0.03, 0.05], [-0.74 * kx, L.boomH / 2 + 0.16 * ky, 0.04], [-0.96 * kx, L.boomH / 2 - 0.02, 0.05]], L.boomW * 0.94, { bevel: 0.016 })} material={mats.paint} />
                  </>
                )}
                {!slew && <group userData={piece('hoist:winch')}>{winch([heel.x, heel.y, 0])}</group>}
                {/* rope from the drum over the boom to the head */}
                <mesh ref={boomRope} userData={{ ...PIVOT, piece: 'hoist:rope' }} geometry={geo.cylY0(0.008, 1, 6)} material={mats.steel} />

                {/* pick points: a big hook on a painted bracket, two lugs nearer the mouth */}
                <group position={[baseEnd * 0.63, -L.boomH / 2, 0]}>
                  {zs.map((s) => (
                    <mesh key={s} geometry={plate([[-0.18, 0.02], [0.18, 0.02], [0.07, -0.17, 0.04], [-0.07, -0.17, 0.04]], 0.03, { bevel: 0.007 })} material={mats.paint} position={[0, 0, s * 0.055]} />
                  ))}
                  <group ref={(el) => void (pickHooks.current[0] = el)} userData={PIVOT} position={[0, -0.12, 0]}>
                    <mesh geometry={geo.box(0.07, 0.14, 0.07, 0.02)} material={mats.paint} position={[0, -0.05, 0]} />
                    <ForgedHook scale={0.62 * k} y={-0.11} />
                  </group>
                </group>
                {[0.82, 0.96].map((f) => (
                  <mesh key={f} geometry={plate([...arcPoints(0, -0.12, 0.065, 180, 360, 8), [0.12, 0.01], [-0.12, 0.01]], 0.06, { bevel: 0.01, holes: [arcPoints(0, -0.12, 0.026, 0, 360, 12)] })} material={mats.blackGloss} position={[baseEnd * f, -L.boomH / 2, 0]} />
                ))}
                {/* round work lamp beside the cylinder lugs */}
                <group position={[L.liftRod[0] + 0.2 * kx, -L.boomH / 2 - 0.1, L.boomW / 2 + 0.02]}>
                  <mesh geometry={geo.cylZ(0.075, 0.07, 28)} material={mats.trim} rotation={[0, Math.PI / 2, 0]} />
                  <mesh geometry={geo.cylZ(0.062, 0.01, 28)} material={mats.lamp} position={[0.037, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
                </group>
                {/* boom-mounted hoses continue from the pivot axis */}
                <Hose circuit="extension" radius={0.02} points={[[0, -cal.axisOffsetM, -0.3 * kz], [0.2, 0.05, -0.27 * kz], [0.5, L.boomH / 2 + 0.025, -0.12], [baseEnd - 0.2, L.boomH / 2 + 0.025, -0.12]]} />
                {!slew && <Hose circuit="hoist" radius={0.02} points={[[0, -cal.axisOffsetM, 0.3 * kz], [-0.3, 0.02, 0.27 * kz], [heel.x + 0.2, heel.y - 0.12, L.boomW / 2 + 0.1], [heel.x, heel.y, L.boomW / 2 + 0.1]]} />}
                {inner > 0 && renderSection(0)}
              </group>
            </group>

            {/* ropes (N falls) + hook block */}
            <group ref={falls} userData={{ ...PIVOT, piece: 'hoist:rope' }}>
              {fallOffsets.map((o, i) => (
                <mesh key={`fall${i}`} geometry={geo.cylY0(0.0065, 1, 6)} material={mats.steel} position={[o.x, 0, o.z]} />
              ))}
            </group>
            <group ref={hook} userData={{ ...PIVOT, piece: 'hoist:hook' }}>
              <HookBlock scale={L.hookScale * 0.9} sheaves={blockSheaves} />
              <CraneHookTools tool={hookTool} />
            </group>

            {/* Chapter 3 — custom GLSL reach / height envelope in the boom plane */}
            <group userData={piece('none')}>
              <WorkingEnvelope ref={envelope} origin={envOrigin} size={envSize} params={envParams} position={[0, 0, L.pivot.z]} />
            </group>
          </>,
        )}
      </group>
    </RigBatch>
    </>
  );
}

/** Black boom head with chevron sheave plates, spinning sheave pack and the capacity at full reach. */
function BoomHead({
  L,
  sectionH,
  sectionW,
  lRet,
  flyJib,
  sheaves,
  plateText,
}: {
  L: Layout;
  sectionH: number;
  sectionW: number;
  lRet: number;
  flyJib: boolean;
  sheaves: RefObject<Group | null>;
  plateText: string;
}) {
  const mats = useMats();
  const k = Math.min(L.kx, L.ky);
  const cheek = plate([[-0.36 * k, -0.2 * k, 0.04], [-0.2 * k, -0.36 * k, 0.04], [0.12 * k, -0.36 * k, 0.05], [0.31 * k, -0.14 * k, 0.05], [0.31 * k, 0.2 * k, 0.05], [0.16 * k, 0.37 * k, 0.05], [-0.2 * k, 0.33 * k, 0.04], [-0.36 * k, 0.16 * k, 0.04]], 0.035, { bevel: 0.008 });
  return (
    <group position={[lRet, 0, 0]}>
      <mesh geometry={geo.box(0.5 * k, sectionH + 0.06, sectionW + 0.05, 0.03)} material={mats.blackGloss} position={[-0.42 * k, 0, 0]} />
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={cheek} material={mats.chevron} position={[0, 0, s * (sectionW / 2 + 0.07)]} />
          <mesh geometry={cheek} material={mats.blackGloss} position={[0.012, 0, s * (sectionW / 2 + 0.034)]} />
          {([[-0.24, 0.2], [-0.24, -0.22], [0.1, -0.28], [0.19, 0.16]] as const).map(([x, y]) => (
            <group key={`${x}${y}`} position={[x * k, y * k, s * (sectionW / 2 + 0.095)]}>
              <mesh geometry={geo.cylZ(0.042 * k, 0.05, 24)} material={mats.blackGloss} />
              <mesh geometry={geo.cylZ(0.02 * k, 0.062, 6)} material={mats.steel} />
            </group>
          ))}
          <mesh geometry={geo.box(0.12 * k, 0.07 * k, 0.012, 0.004)} material={mats.reflector} position={[0.08 * k, 0.28 * k, s * (sectionW / 2 + 0.09)]} />
          <group position={[-0.08 * k, 0.05 * k, s * (sectionW / 2 + 0.088)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id={`stencil-${plateText}`} width={0.27 * k} height={0.11 * k} px={512} draw={drawStencil(plateText)} />
          </group>
        </group>
      ))}
      <group ref={sheaves} userData={PIVOT}>
        {[-1, 0, 1].map((j) => (
          <mesh key={j} geometry={geo.cylZ(0.2 * k, 0.045, 24)} material={j === 0 ? mats.steel : mats.graphite} position={[0, 0, j * 0.06]} />
        ))}
        <mesh geometry={geo.box(0.3 * k, 0.02, 0.2, 0)} material={mats.steel} />
      </group>
      <mesh geometry={geo.cylZ(0.05, sectionW + 0.2)} material={mats.chrome} />
      {flyJib && <FlyJib />}
    </group>
  );
}

/** Forged hook with a safety latch, hanging from y. */
function ForgedHook({ scale, y }: { scale: number; y: number }) {
  const mats = useMats();
  const shape = plate(
    [
      [-0.045, 0.02], [0.045, 0.02], [0.05, -0.1, 0.03], [0.115, -0.19, 0.06], [0.145, -0.3, 0.1], [0.09, -0.42, 0.1], [-0.03, -0.47, 0.1], [-0.14, -0.41, 0.08], [-0.17, -0.3, 0.05], [-0.15, -0.26, 0.02],
      [-0.095, -0.3, 0.04], [-0.06, -0.365, 0.05], [0.0, -0.375, 0.05], [0.052, -0.32, 0.05], [0.045, -0.25, 0.05], [-0.02, -0.17, 0.05], [-0.045, -0.1, 0.04],
    ],
    0.085,
    { bevel: 0.026 },
  );
  return (
    <group position={[0, y, 0]} scale={scale}>
      <mesh geometry={shape} material={mats.blackGloss} />
      <mesh geometry={geo.box(0.02, 0.17, 0.03, 0.006)} material={mats.steel} position={[-0.09, -0.2, 0]} rotation={[0, 0, -0.62]} />
    </group>
  );
}

/** Black hook block with chevron cheek plates, sheave pack and forged hook. */
function HookBlock({ scale, sheaves }: { scale: number; sheaves: RefObject<Group | null> }) {
  const mats = useMats();
  const cheek = plate([[-0.2, -0.02, 0.03], [0.2, -0.02, 0.03], [0.22, -0.12, 0.03], [0.22, -0.46, 0.04], [0.15, -0.56, 0.03], [-0.15, -0.56, 0.03], [-0.22, -0.46, 0.04], [-0.22, -0.12, 0.03]], 0.035, { bevel: 0.008 });
  return (
    <group scale={scale}>
      <group ref={sheaves} userData={PIVOT} position={[0, -0.2, 0]}>
        {[-1, 0, 1].map((j) => (
          <mesh key={j} geometry={geo.cylZ(0.15, 0.035, 28)} material={mats.steel} position={[0, 0, j * 0.05]} />
        ))}
      </group>
      <mesh geometry={geo.box(0.36, 0.22, 0.2, 0.03)} material={mats.blackGloss} position={[0, -0.44, 0]} />
      {zs.map((z) => (
        <group key={z} position={[0, 0, z * 0.125]}>
          <mesh geometry={cheek} material={mats.blackGloss} />
          <mesh geometry={plate([[-0.21, -0.03], [0.02, -0.03], [0.02, -0.2], [-0.21, -0.2]], 0.004, { bevel: 0 })} material={mats.chevron} position={[0, 0, z * 0.0185]} />
          <mesh geometry={plate([[-0.21, -0.36], [0.02, -0.36], [0.02, -0.53], [-0.15, -0.54], [-0.21, -0.46]], 0.004, { bevel: 0 })} material={mats.chevron} position={[0, 0, z * 0.0185]} />
          <Bolts at={[[0.12, -0.1, z * 0.02], [0.12, -0.46, z * 0.02], [0, -0.28, z * 0.02]]} radius={0.02} />
        </group>
      ))}
      <mesh geometry={geo.cylY0(0.05, 0.1, 20)} material={mats.steel} position={[0, -0.66, 0]} />
      <ForgedHook scale={0.95} y={-0.64} />
    </group>
  );
}
