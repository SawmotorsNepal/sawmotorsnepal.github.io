import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3, type Group, type Mesh } from 'three';
import type { TruckCraneSpec } from '../../../../data/machines';
import { lookupTable } from '../../../../lib/kinematics';
import { extra, frameDelta, joint, play } from '../../../../lib/stage';
import { clamp, dampFactor, DEG, lerp } from '../../../../lib/tracks';
import { circuitDrive, circuitPressure, globalUniforms, setEngineBay } from '../../../../shaders/uniforms';
import { transient, useExperienceStore } from '../../../../store/useExperienceStore';
import { PIVOT } from '../../batch/bakeRig';
import { RigBatch } from '../../batch/RigBatch';
import { ReachRings, type RingsHandle } from '../../effects/ReachRings';
import { WorkingEnvelope, type EnvelopeHandle, type EnvelopeParams } from '../../effects/WorkingEnvelope';
import { EngineBay } from '../../engine/EngineBay';
import { ExhaustPlume } from '../../engine/ExhaustPlume';
import { groundState } from '../../Ground';
import { CanvasDecal, drawReel, drawRedWhite, drawStencil, drawTag, drawWordmark } from '../../parts/CanvasDecals';
import { along, Bolts } from '../../parts/Details';
import { arcPoints, geo, plate, type Corner, type V3 } from '../../parts/geometry';
import { Hose } from '../../parts/Hose';
import { HydraulicCylinder, type CylinderHandle } from '../../parts/HydraulicCylinder';
import { setLivery, useMats } from '../../parts/MachineMaterials';
import { Strut } from '../../parts/Strut';
import { WheelSet } from '../../parts/WheelSet';
import { Chassis, DriverCab, EngineCover, ExhaustStack, OperatorCab, SlewRing, Superstructure, WinchFrame } from './TruckBody';
import { TRUCK_TRACKS } from './truckChoreography';
import { AIR, BOOM, boomHead, boomLengthAt, ENGINE, F, JIB, LIFT, liftRodAt, sectionTravel, STACK, stageX, TRUCK } from './truckLayout';
import { piece } from '../../explorer/piece';

/**
 * FORMA FETC 800 — 80 T truck mounted crane on an 8x4x4 chassis, modelled on the leaflet.
 * Bodywork lives in TruckBody.tsx, measurements in truckLayout.ts.
 *
 * Hierarchy:
 *   truck (nose towards −x on stage)
 *   ├─ chassis, road cab, engine cover
 *   ├─ axles 1 and 2: every wheel steers on its own pin; axles 3 and 4 with twin wheels
 *   ├─ outrigger beams (two stages per side), jacks, fifth jack under the cab
 *   └─ upper part  ← rotation.y = slew, without end
 *      ├─ turntable, crane cab, counterweight, two winches
 *      ├─ derricking cylinder
 *      ├─ boom  ← rotation.z = luff (−2° … +80°)
 *      │   └─ section 2 → 3 → 4 → 5  ← position.x → head (+ lattice jib)
 *      └─ hook block on its falls, reach projection (Chapter 3)
 */

const UP = new Vector3(0, 1, 0);
const vA = new Vector3();
const vB = new Vector3();
const vD = new Vector3();
const q = new Quaternion();
const travel = [0, 0, 0, 0];
const zs = [1, -1] as const;
const TURN = Math.PI * 2;
/** Radii of the load table that are drawn on the ground. */
const RING_RADII = [4, 6, 8, 10, 12];
const FALLS = 8;
const DRUM_R = 0.26;
const WINCH_X = [-2.72, -3.5] as const;

/** Retracted, each section still shows its collar. */
const STEP = 0.31;
const HEAD = BOOM.retracted;
/** Front end of section i (0 = base) along the boom, retracted. */
const end = (i: number) => HEAD - 0.62 - (4 - i) * STEP;

export default function TruckRig({ spec }: { spec: TruckCraneSpec }) {
  const mats = useMats();
  const beacon = useExperienceStore((s) => s.attachments.beacon);
  const jib = useExperienceStore((s) => s.attachments.latticeJib);
  const jibOffset = useExperienceStore((s) => s.attachments.jibOffset);

  const steered = useRef<(Group | null)[]>([]);
  const beams = useRef<(Group | null)[]>([]);
  const reach = useRef<(Group | null)[]>([]);
  const jacks = useRef<(Group | null)[]>([]);
  const fifth = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const boom = useRef<Group>(null);
  const sections = useRef<(Group | null)[]>([]);
  const lift = useRef<CylinderHandle>(null);
  const drum = useRef<Group>(null);
  const boomRope = useRef<Mesh>(null);
  const sheaves = useRef<Group>(null);
  const blockSheaves = useRef<Group>(null);
  const hook = useRef<Group>(null);
  const falls = useRef<Group>(null);
  const envelope = useRef<EnvelopeHandle>(null);
  const rings = useRef<RingsHandle>(null);

  const start = { luff: 0, ext: 0, slew: 0, beams: 0, jacks: 0, steer: 0, rope: 0.75 };
  const pose = useRef({ ...start, roll: 0, env: 0, envReveal: 0, rings: 0, first: true });
  const prev = useRef({ ...start });

  useEffect(() => {
    setLivery(spec.id);
    globalUniforms.uBpScanMin.value = stageX(TRUCK.front + 2.2);
    globalUniforms.uBpScanMax.value = stageX(-TRUCK.tail) + 0.6;
    setEngineBay([stageX(F(1.94)), 1.2, -1.6], [stageX(F(4.1)), 3.2, 1.6], TRUCK.deck - 0.2, 0.78);
  }, [spec.id]);

  const envParams = useMemo<EnvelopeParams>(
    () => ({
      pivot: [BOOM.pivot[0], BOOM.pivot[1]],
      rMin: BOOM.retracted,
      rMax: BOOM.max,
      aMin: 0,
      aMax: spec.boom.luffing.maxDeg * DEG,
      vLines: [4, 8, 12, 16, 20, 24, 28, 32],
      hLines: [],
    }),
    [spec],
  );
  const envOrigin = useMemo(() => [-3.5, -0.4] as const, []);
  const envSize = useMemo(() => [BOOM.max + 4, BOOM.max + 5.5] as const, []);

  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const p = pose.current;
    const pv = prev.current;
    const cf = transient.cf;
    const snap = transient.snapThisFrame || p.first;
    p.first = false;
    const kd = snap ? 1 : dampFactor(5.5, dt);
    const now = (name: keyof typeof TRUCK_TRACKS) => joint(name, TRUCK_TRACKS[name], cf);

    p.luff += (now('luff') * DEG - p.luff) * kd;
    p.ext += (now('ext') - p.ext) * kd;
    p.beams += (now('beams') - p.beams) * kd;
    p.jacks += (now('jacks') - p.jacks) * kd;
    p.steer += (now('steer') * DEG - p.steer) * kd;
    p.roll += (now('roll') - p.roll) * kd;
    p.env += (now('envelope') - p.env) * kd;
    p.envReveal += (now('envelopeReveal') - p.envReveal) * kd;
    p.rings += (now('rings') - p.rings) * kd;
    // The shorter way round: a jump through the page never winds the boom back through its turns.
    const goal = now('slew') * DEG;
    const way = ((((goal - p.slew) % TURN) + 1.5 * TURN) % TURN) - 0.5 * TURN;
    p.slew += snap ? goal - p.slew : way * kd;
    groundState.opacity = 1;

    // ── chassis ───────────────────────────────────────────────────────────
    // Both front axles turn about one point, so the second one steers with less.
    const second = Math.atan(Math.tan(p.steer) * ((TRUCK.axles[1] - TRUCK.axles[2]) / (TRUCK.axles[0] - TRUCK.axles[2])));
    steered.current.forEach((g, i) => g && (g.rotation.y = i < 2 ? p.steer : second));
    const { stowed, spread } = TRUCK;
    zs.forEach((s, i) => {
      const out = (spread - stowed) * p.beams;
      const first = beams.current[i];
      const tip = reach.current[i];
      if (first) first.position.z = s * out * 0.5;
      if (tip) tip.position.z = s * out * 0.5;
      const j = jacks.current[i];
      if (j) j.position.y = -0.5 * p.jacks;
    });
    if (fifth.current) fifth.current.position.y = -0.34 * p.jacks;

    // ── upper part and boom ───────────────────────────────────────────────
    if (upper.current) upper.current.rotation.y = p.slew;
    if (boom.current) boom.current.rotation.z = p.luff;
    const L = boomLengthAt(p.ext);
    sectionTravel(L, travel);
    sections.current.forEach((g, i) => g && (g.position.x = travel[i]));
    const c = Math.cos(p.luff);
    const s = Math.sin(p.luff);
    const [headX, headY] = boomHead(p.luff, L);
    // The sheaves stand a little ahead of and below the boom axis.
    const tipX = headX + 0.12 * c + 0.36 * s;
    const tipY = headY + 0.12 * s - 0.36 * c;
    p.rope += (Math.max(0.4, Math.min(now('rope'), tipY - 2.2)) - p.rope) * kd;

    const [rx, ry] = liftRodAt(p.luff);
    lift.current?.set(vA.set(BOOM.liftBase[0], BOOM.liftBase[1], 0), vB.set(rx, ry, 0));

    const payout = p.rope * FALLS + L;
    if (drum.current) drum.current.rotation.z = -payout / DRUM_R;
    if (sheaves.current) sheaves.current.rotation.z = -p.rope / 0.26;
    if (blockSheaves.current) blockSheaves.current.rotation.z = p.rope / 0.22;
    // Rope from the winch on the tail over the boom to its head, in boom space
    const rope = boomRope.current;
    if (rope) {
      const wx = WINCH_X[0] - BOOM.pivot[0];
      const wy = 3.54 + DRUM_R - BOOM.pivot[1];
      vA.set(wx * c + wy * s, wy * c - wx * s, 0);
      vB.set(L - 0.06, 0.48, 0);
      vD.subVectors(vB, vA);
      const len = vD.length();
      rope.position.copy(vA);
      rope.quaternion.copy(q.setFromUnitVectors(UP, vD.normalize()));
      rope.scale.y = len;
    }
    const swing = extra('sway') * DEG * Math.sin((play.time * TURN) / 2.5);
    const hookX = tipX + p.rope * Math.sin(swing);
    const hookY = tipY - p.rope * Math.cos(swing);
    for (const g of [hook.current, falls.current]) {
      if (!g) continue;
      g.position.set(hookX, hookY, 0);
      g.rotation.z = swing;
    }
    if (falls.current) falls.current.scale.y = Math.max(p.rope, 0.01);

    // ── actuator velocities → hydraulic circuits ─────────────────────────
    const inv = snap ? 0 : 1 / Math.max(dt, 1e-3);
    const rate = (a: number, b: number, full: number) => clamp(((a - b) * inv) / full, -1, 1);
    const vLuff = rate(p.luff, pv.luff, 35 * DEG);
    const vExt = rate(p.ext, pv.ext, 0.5);
    const vSlew = rate(p.slew, pv.slew, 90 * DEG);
    const vOut = rate(p.beams + p.jacks, pv.beams + pv.jacks, 1.2);
    const vRope = rate(p.rope, pv.rope, 2);
    const vSteer = rate(p.steer, pv.steer, 60 * DEG);
    const drive = (id: keyof typeof circuitDrive, velocity: number, load: number) => {
      circuitDrive[id].velocity = velocity;
      circuitDrive[id].load = load;
    };
    drive('lift', vLuff, 0.24 + 0.42 * (L / BOOM.max) * Math.max(c, 0));
    drive('extension', vExt, 0.15);
    drive('slew', vSlew, 0.06);
    drive('support', vOut, 0.05 + 0.22 * p.jacks);
    drive('hoist', vRope, 0.12);
    drive('steering', vSteer, 0.08);
    drive('supply', Math.max(...[vLuff, vExt, vSlew, vOut, vRope].map(Math.abs)), 0.25);
    Object.assign(pv, { luff: p.luff, ext: p.ext, slew: p.slew, beams: p.beams, jacks: p.jacks, steer: p.steer, rope: p.rope });

    // ── telemetry ─────────────────────────────────────────────────────────
    const radius = Math.max(0, tipX);
    const rated = lookupTable(spec.table, L, radius);
    const down = p.jacks > 0.98;
    const t = transient.telemetry;
    t.luffDeg = p.luff / DEG;
    t.boomLengthM = L;
    t.radiusM = radius;
    t.tipHeightM = tipY;
    t.hookHeightM = hookY - 1.5;
    t.swlT = down ? rated.capacityT : Number.NaN;
    t.swlRow = down ? rated.row : -1;
    t.swlCol = rated.col;
    t.slewDeg = (((p.slew / DEG) % 360) + 360) % 360;
    t.steerDeg = p.steer / DEG;
    t.supportPct = lerp(p.beams * 60, 100, p.jacks);
    t.pressurePct = circuitPressure('lift') * 100;
    t.flowDir = Math.abs(vLuff) < 0.03 ? 0 : Math.sign(vLuff);

    rings.current?.set(p.rings, tipX, Math.PI + p.slew);
    const bx = headX - BOOM.pivot[0];
    const by = headY - BOOM.pivot[1];
    envelope.current?.update({
      rCur: Math.hypot(bx, by),
      aCur: Math.atan2(by, bx),
      tipU: headX,
      tipV: headY,
      reveal: p.envReveal,
      opacity: p.env,
      activeVLine: -1,
    });
  });

  const getRoll = () => pose.current.roll;
  const { axles, tyre, trackFront, trackRear, halfW, deck } = TRUCK;
  const R = tyre.diameterM / 2;
  const [px, py] = BOOM.pivot;

  /** Boom section i + 1 with its white collar and everything that slides out of it. */
  const renderSection = (i: number): ReactNode => {
    const [h, w] = BOOM.sections[i + 1];
    const x = end(i + 1);
    const length = 9.3 - i * 0.14;
    return (
      <group ref={(el) => void (sections.current[i] = el)} userData={PIVOT}>
        <mesh geometry={boomProfile(h, w, length)} material={mats.paint} position={[x - length / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={boomProfile(h + 0.1, w + 0.09, 0.1)} material={mats.paint} position={[x - 0.06, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        {/* clamp on top with its bolts, as on the photo */}
        <mesh geometry={plate([[-0.16, 0], [0.03, 0], [0.01, 0.13, 0.03], [-0.1, 0.15, 0.03]], w * 0.5, { bevel: 0.01 })} material={mats.paint} position={[x, h / 2 + 0.03, 0]} />
        <mesh geometry={geo.cylZ(0.03, w * 0.56, 16)} material={mats.blackGloss} position={[x - 0.06, h / 2 + 0.1, 0]} />
        {zs.map((s) => (
          <Bolts key={s} at={along([x - 0.06, -h * 0.22, s * (w / 2 + 0.046)], [x - 0.06, h * 0.34, s * (w / 2 + 0.046)], 4)} radius={0.014} />
        ))}
        {i + 1 < 4 ? renderSection(i + 1) : <Head sheaves={sheaves} jib={jib} offset={jibOffset} />}
      </group>
    );
  };
  const baseEnd = end(0);
  const [bh, bw] = BOOM.sections[0];
  const baseLength = baseEnd + 0.42;

  return (
    <>
      <ReachRings ref={rings} x={stageX(0)} radii={RING_RADII} />
      <ExhaustPlume origin={[STACK.base[0] + 0.2, STACK.base[1] + STACK.height + 0.1, STACK.base[2]]} direction={[1, 0.35, 0]} />
      <RigBatch>
        <EngineBay position={ENGINE.position} scale={ENGINE.scale} facing={-1} stack={{ base: STACK.base, height: STACK.height, bend: 1 }} airCleaner={AIR} ats={false} />
        <group userData={piece('cooling:exhaust')}>
          <ExhaustStack />
        </group>
        <group position={[stageX(0), 0, 0]} rotation={[0, Math.PI, 0]}>
          <Chassis />
          <group userData={piece('cabin:cab')}>
            <DriverCab beacon={beacon} />
          </group>
          <EngineCover />
          <group userData={piece('slewing:ring')}>
            <SlewRing />
          </group>

          {/* ── wheels: 4 steered, then 2 axles with twin wheels ── */}
          {[0, 1].flatMap((a) =>
            zs.map((s, j) => (
              <group key={`${a}${s}`} ref={(el) => void (steered.current[a * 2 + j] = el)} userData={{ ...PIVOT, piece: 'wheels:front' }} position={[axles[a], 0, (s * trackFront) / 2]}>
                <WheelSet wheels={[{ x: 0, y: R, z: 0, mirror: s < 0 }]} diameter={tyre.diameterM} width={tyre.widthM} rimRatio={0.52} getRoll={getRoll} />
              </group>
            )),
          )}
          <group userData={piece('wheels:rear')}>
            {[2, 3].map((a) => (
              <WheelSet key={a} wheels={zs.flatMap((s) => zs.map((d) => ({ x: axles[a], y: R, z: s * (trackRear / 2 + d * (tyre.widthM / 2 + 0.014)), mirror: s < 0 })))} diameter={tyre.diameterM} width={tyre.widthM} rimRatio={0.52} getRoll={getRoll} />
            ))}
          </group>

          {/* ── outriggers: both beams of one side move together ── */}
          {zs.map((s, i) => (
            <group key={`o${s}`} ref={(el) => void (beams.current[i] = el)} userData={{ ...PIVOT, piece: 'chassis:outriggers' }}>
              {[TRUCK.jacks.front, TRUCK.jacks.rear].map((x0) => {
                const x = x0 + (s < 0 ? TRUCK.jacks.stagger : 0);
                return (
                  <group key={x} position={[x, 1.14, 0]}>
                    <mesh geometry={geo.box(0.3, 0.42, 2.2, 0.012)} material={mats.graphite} position={[0, 0, s * 0.3]} />
                    <Stripes s={s} x={0.152} z={1.02} width={0.74} height={0.4} />
                  </group>
                );
              })}
              <group ref={(el) => void (reach.current[i] = el)} userData={PIVOT}>
                {[TRUCK.jacks.front, TRUCK.jacks.rear].map((x0) => {
                  const x = x0 + (s < 0 ? TRUCK.jacks.stagger : 0);
                  return (
                    <group key={x} position={[x, 1.14, 0]}>
                      <mesh geometry={geo.box(0.25, 0.35, 2.1, 0.01)} material={mats.graphite} position={[0, 0, s * 0.28]} />
                      <Stripes s={s} x={0.128} z={0.82} width={0.9} height={0.335} />
                      <mesh geometry={geo.cylZ(0.05, 0.27, 20)} material={mats.blackGloss} position={[0, 0.02, s * 0.9]} rotation={[0, Math.PI / 2, 0]} />
                      {/* jack housing at the end */}
                      <mesh geometry={geo.cylY0(0.11, 1.02, 28)} material={mats.graphite} position={[0, -0.28, s * TRUCK.stowed]} />
                      <mesh geometry={geo.box(0.29, 0.4, 0.16, 0.02)} material={mats.graphite} position={[0, 0, s * (TRUCK.stowed - 0.06)]} />
                    </group>
                  );
                })}
                <group ref={(el) => void (jacks.current[i] = el)} userData={PIVOT}>
                  {[TRUCK.jacks.front, TRUCK.jacks.rear].map((x0) => {
                    const x = x0 + (s < 0 ? TRUCK.jacks.stagger : 0);
                    return (
                      <group key={x} position={[x, 0, s * TRUCK.stowed]}>
                        <mesh geometry={geo.cylY0(0.07, 1.1, 24)} material={mats.chrome} position={[0, 0.58, 0]} />
                        <mesh geometry={geo.cyl(0.1, 0.24, 0.07, 32)} material={mats.graphite} position={[0, 0.56, 0]} />
                        <mesh geometry={geo.cylY0(0.25, 0.03, 32)} material={mats.graphite} position={[0, 0.5, 0]} />
                      </group>
                    );
                  })}
                </group>
              </group>
            </group>
          ))}
          <mesh geometry={geo.cylY0(0.1, 0.5, 24)} material={mats.graphite} position={[F(1.15), 0.52, 0]} />
          <group ref={fifth} userData={PIVOT} position={[0, 0, 0]}>
            <mesh geometry={geo.cylY0(0.065, 0.6, 20)} material={mats.chrome} position={[F(1.15), 0.4, 0]} />
            <mesh geometry={geo.cyl(0.08, 0.2, 0.06, 28)} material={mats.graphite} position={[F(1.15), 0.38, 0]} />
          </group>

          <group userData={piece('hydraulics:lines')}>
            {/* ── oil: pump on the gearbox → valves → swivel in the ring, jacks ── */}
            <Hose circuit="supply" radius={0.032} points={[[F(3.95), 1.3, 0.2], [F(4.9), 1.42, 0.34], [2.0, 1.4, 0.4], [0.5, 1.5, 0.2], [0, deck + 0.2, 0]]} />
            <Hose circuit="supply" radius={0.032} points={[[1.42, 1.2, -(halfW - 0.5)], [1.0, 1.34, -0.4], [0.3, 1.5, -0.1], [0, deck + 0.2, 0]]} />
            {zs.map((s) => (
              <group key={`oh${s}`}>
                <Hose circuit="support" radius={0.02} points={[[1.3, 1.44, 0], [2.4, 1.46, s * 0.3], [TRUCK.jacks.front, 1.46, s * (halfW - 0.25)]]} />
                <Hose circuit="support" radius={0.02} points={[[1.3, 1.44, 0], [-1.6, 1.46, s * 0.3], [TRUCK.jacks.rear + 0.2, 1.46, s * (halfW - 0.25)]]} />
                <Hose circuit="steering" radius={0.018} points={[[F(2.5), 1.12, s * 0.2], [axles[0], 0.94, s * 0.5], [axles[0] + 0.1, 0.72, s * 0.8]]} />
              </group>
            ))}
          </group>

          {/* ═════════════ UPPER PART (slews) ═════════════ */}
          <group ref={upper} userData={{ ...PIVOT, piece: 'slewing:upper' }}>
            <Superstructure />
            <group userData={piece('crane-cab:cab')}>
              <OperatorCab />
            </group>
            <group userData={piece('hoist:winches')}>
              {WINCH_X.map((x) => (
                <WinchFrame key={x} x={x} />
              ))}
              {WINCH_X.map((x, i) => (
                <group key={`d${x}`} ref={i === 0 ? drum : undefined} userData={i === 0 ? PIVOT : undefined} position={[x, 3.54, 0]}>
                  <mesh geometry={geo.cylZ(DRUM_R, 0.8, 40)} material={mats.graphite} />
                  {Array.from({ length: 13 }, (_, j) => (
                    <mesh key={j} geometry={geo.torus(DRUM_R + 0.004, 0.02)} material={mats.steel} position={[0, 0, (j - 6) * 0.058]} />
                  ))}
                </group>
              ))}
            </group>

            <group userData={piece('hydraulics:upper')}>
              <Hose circuit="lift" radius={0.03} points={[[0, deck + 0.2, 0], [0.3, 2.14, 0.2], [BOOM.liftBase[0] - 0.02, BOOM.liftBase[1] - 0.06, 0.24]]} />
              <Hose circuit="extension" radius={0.026} points={[[0, deck + 0.2, 0], [-0.7, 2.5, 0.24], [px, py, 0.3]]} />
              <Hose circuit="hoist" radius={0.024} points={[[0, deck + 0.2, 0], [-1.2, 2.6, 0.3], [-2.3, 3.1, 0.6], [WINCH_X[0], 3.5, 0.68]]} />
              <Hose circuit="slew" radius={0.022} points={[[0, deck + 0.2, 0], [0.4, 2.1, 0.5], [0.72, 2.3, 0.72]]} />
            </group>
            <group userData={piece('slewing:drive')}>
              <mesh geometry={geo.cylY0(0.13, 0.4, 24)} material={mats.graphite} position={[0.72, 2.0, 0.72]} />
              <mesh geometry={geo.cylY0(0.09, 0.2, 20)} material={mats.blackGloss} position={[0.72, 2.4, 0.72]} />
            </group>

            <group userData={piece('hydraulics:derricking-cylinder')}>
              <HydraulicCylinder ref={lift} radius={0.17} barrelLength={LIFT.barrelLength} rodLength={LIFT.rodLength} circuit="lift" barrel="paint" />
            </group>

            {/* ── BOOM ── */}
            <group ref={boom} userData={{ ...PIVOT, piece: 'boom:boom' }} position={[px, py, 0]}>
              <mesh geometry={boomProfile(bh, bw, baseLength)} material={mats.paint} position={[baseEnd - baseLength / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
              <mesh geometry={boomProfile(bh + 0.1, bw + 0.09, 0.12)} material={mats.paint} position={[baseEnd - 0.07, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
              {[2.6, 6.45].map((x) => (
                <mesh key={x} geometry={boomProfile(bh + 0.05, bw + 0.05, 0.06)} material={mats.paint} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
              ))}
              {/* lug of the derricking cylinder: a long foot welded under the boom */}
              {zs.map((s) => (
                <mesh key={s} geometry={plate([[BOOM.liftRod[0] - 0.3, BOOM.liftRod[1] - 0.04, 0.12], [BOOM.liftRod[0] + 0.16, BOOM.liftRod[1] - 0.06, 0.12], [BOOM.liftRod[0] + 0.3, -0.36, 0.05], [BOOM.liftRod[0] + 1.5, -0.36, 0.05], [BOOM.liftRod[0] + 1.4, -0.28], [BOOM.liftRod[0] - 0.5, -0.28]], 0.07, { bevel: 0.012 })} material={mats.paint} position={[0, 0, s * 0.24]} />
              ))}
              <mesh geometry={geo.cylZ(0.085, 0.66, 28)} material={mats.blackGloss} position={[BOOM.liftRod[0], BOOM.liftRod[1], 0]} />
              {/* lettering: logo and badge towards the head, stripes towards the cab */}
              {zs.map((s) => (
                <group key={`bl${s}`}>
                  <group position={[7.35, 0.08, s * (bw / 2 + 0.004)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
                    <CanvasDecal id="wordmark" width={1.5} height={0.4} draw={drawWordmark} />
                  </group>
                  <group position={[5.75, 0.03, s * (bw / 2 + 0.004)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
                    <CanvasDecal id="badge-fetc" width={0.94} height={0.22} draw={drawTag('FETC800')} />
                  </group>
                  <mesh geometry={plate([[1.9, -0.02], [3.6, -0.02], [3.52, 0.12], [1.9, 0.12]], 0.004, { bevel: 0 })} material={mats.trim} position={[0, 0, s * (bw / 2 + 0.003)]} />
                  <mesh geometry={plate([[1.5, -0.02], [1.76, -0.02], [1.76, 0.12], [1.5, 0.12]], 0.004, { bevel: 0 })} material={mats.reflector} position={[0, 0, s * (bw / 2 + 0.003)]} />
                  {[0.7, 0.96, 1.22].map((x) => (
                    <mesh key={x} geometry={plate([[x, -0.02], [x + 0.12, -0.02], [x + 0.12, 0.12], [x, 0.12]], 0.004, { bevel: 0 })} material={mats.trim} position={[0, 0, s * (bw / 2 + 0.003)]} />
                  ))}
                </group>
              ))}
              {/* cable reel on the left side of the boom, rope guides on top */}
              <group position={[4.75, 0.04, -(bw / 2)]}>
                <mesh geometry={geo.cylZ(0.21, 0.14, 40)} material={mats.blackGloss} position={[0, 0, -0.08]} />
                <mesh geometry={geo.cylZ(0.235, 0.02, 40)} material={mats.graphite} position={[0, 0, -0.16]} />
                <group position={[0, 0, -0.172]} rotation={[0, Math.PI, 0]}>
                  <CanvasDecal id="reel" width={0.42} height={0.42} px={512} draw={drawReel} />
                </group>
              </group>
              {[1.2, 4.2, 7.2].map((x) => (
                <group key={x} position={[x, bh / 2, 0]}>
                  <mesh geometry={plate([[-0.06, 0], [0.06, 0], [0.04, 0.12, 0.02], [-0.04, 0.12, 0.02]], 0.04, { bevel: 0.006 })} material={mats.paint} />
                  <mesh geometry={geo.cylZ(0.05, 0.24, 20)} material={mats.blackGloss} position={[0, 0.12, 0]} />
                </group>
              ))}
              <mesh ref={boomRope} userData={{ ...PIVOT, piece: 'hoist:rope' }} geometry={geo.cylY0(0.011, 1, 6)} material={mats.steel} />
              {jib === 'none' && <StowedJib />}
              {renderSection(0)}
            </group>

            <group ref={falls} userData={{ ...PIVOT, piece: 'hoist:rope' }}>
              {Array.from({ length: FALLS }, (_, i) => (
                <mesh key={i} geometry={geo.cylY0(0.01, 1, 6)} material={mats.steel} position={[i % 2 ? 0.13 : -0.13, 0, (i - (FALLS - 1) / 2) * 0.055]} />
              ))}
            </group>
            <group ref={hook} userData={{ ...PIVOT, piece: 'hoist:hook' }}>
              <Block sheaves={blockSheaves} />
            </group>
            <group userData={piece('none')}>
              <WorkingEnvelope ref={envelope} origin={envOrigin} size={envSize} params={envParams} />
            </group>
          </group>
        </group>
      </RigBatch>
    </>
  );
}

/** U-shaped boom section: flat on top, round belly below. Extruded along z, centred. */
function boomProfile(h: number, w: number, length: number) {
  const r = w / 2;
  const belly = h / 2 - r * 0.72;
  const points: Corner[] = [[r, h / 2, 0.05], [-r, h / 2, 0.05], ...arcPoints(0, -belly, 1, 180, 360, 14).map(([x, y]): Corner => [x * r, -belly + (y + belly) * r * 0.72])];
  return plate(points, length, { bevel: 0.012 });
}

/** Red and white warning stripes on both faces of an outrigger beam. */
function Stripes({ s, x, z, width, height }: { s: 1 | -1; x: number; z: number; width: number; height: number }) {
  return (
    <>
      {zs.map((f) => (
        <group key={f} position={[f * x, 0, s * z]} rotation={[0, (f * Math.PI) / 2, 0]}>
          <CanvasDecal id="stripes" width={width} height={height} px={512} draw={drawRedWhite} />
        </group>
      ))}
    </>
  );
}

/** Boom head: striped cheek plates, six sheaves, the single rope sheave in front, and the jib where it is fitted. */
function Head({ sheaves, jib, offset }: { sheaves: RefObject<Group | null>; jib: 'none' | 'short' | 'long'; offset: number }) {
  const mats = useMats();
  const [h, w] = BOOM.sections[4];
  const cheek: Corner[] = [[-0.62, -0.28, 0.04], [-0.1, -0.56, 0.05], [0.26, -0.56, 0.06], [0.36, -0.3, 0.06], [0.36, 0.34, 0.06], [0.16, 0.54, 0.06], [-0.18, 0.5, 0.05], [-0.62, 0.3, 0.04]];
  return (
    <group position={[HEAD, 0, 0]}>
      <mesh geometry={geo.box(0.5, h + 0.04, w + 0.04, 0.02)} material={mats.graphite} position={[-0.4, 0, 0]} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * (w / 2 + 0.06)]}>
          <mesh geometry={plate(cheek, 0.04, { bevel: 0.01 })} material={mats.graphite} />
          <group position={[-0.12, 0, s * 0.022]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="stripes-head" width={0.9} height={0.92} px={512} draw={drawRedWhite} geometry={cutOut(cheek, s)} />
          </group>
          {([[0.12, -0.36], [0.06, 0.34]] as const).map(([x, y]) => (
            <group key={y} position={[x, y, s * 0.04]}>
              <mesh geometry={geo.cylZ(0.085, 0.06, 28)} material={mats.paint} />
              <mesh geometry={geo.cylZ(0.04, 0.08, 6)} material={mats.steel} />
            </group>
          ))}
          <group position={[-0.34, -0.02, s * 0.028]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="stencil-80T" width={0.3} height={0.12} px={512} draw={drawStencil('80T')} />
          </group>
        </group>
      ))}
      <group ref={sheaves} userData={PIVOT} position={[0.12, -0.36, 0]}>
        {[-2, -1, 0, 1, 2].map((j) => (
          <mesh key={j} geometry={geo.cylZ(0.24, 0.05, 32)} material={j % 2 ? mats.steel : mats.graphite} position={[0, 0, j * 0.075]} />
        ))}
        <mesh geometry={geo.box(0.36, 0.03, 0.36, 0)} material={mats.steel} />
      </group>
      <mesh geometry={geo.cylZ(0.18, 0.2, 32)} material={mats.graphite} position={[0.06, 0.34, 0]} />
      {/* single-line sheave, over-hoist weight */}
      <mesh geometry={plate([[0.3, -0.1], [0.66, -0.06, 0.05], [0.66, 0.1, 0.05], [0.3, 0.16]], 0.1, { bevel: 0.01 })} material={mats.graphite} />
      <mesh geometry={geo.cylZ(0.11, 0.05, 28)} material={mats.steel} position={[0.6, 0.02, 0]} />
      {jib !== 'none' && (
        <group position={[0.3, 0.1, 0]} rotation={[0, 0, -offset * DEG]}>
          <Jib long={jib === 'long'} />
        </group>
      )}
    </group>
  );
}

const cutOuts = new Map<number, ReturnType<typeof plate>>();
/** Outline of the cheek plate as the carrier of its stripes, with the picture stretched over it. */
function cutOut(outline: readonly Corner[], side: 1 | -1) {
  let g = cutOuts.get(side);
  if (!g) {
    g = plate(side > 0 ? outline.map(([x, y, r]): Corner => [x + 0.12, y, r]) : outline.map(([x, y, r]): Corner => [-x - 0.12, y, r]).reverse(), 0.002, { bevel: 0 }).clone();
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.0 + 0.5, p.getY(i) / 1.12 + 0.5);
    cutOuts.set(side, g);
  }
  return g;
}

/** Bars of a lattice: four chords that run together at both ends, with diagonals between them. */
function Lattice({ length, root, tip, bays }: { length: number; root: readonly [h: number, w: number]; tip: readonly [h: number, w: number]; bays: number }) {
  const mats = useMats();
  /** Corner of the truss at share t of its length. It is full size from the second to the last but one bay. */
  const corner = (t: number, y: 1 | -1, z: 1 | -1): V3 => {
    const k = Math.min(1, t / 0.12);
    const e = Math.min(1, (1 - t) / 0.16);
    const h = lerp(root[0], 0.62, k) * (e < 1 ? lerp(tip[0] / 0.62, 1, e) : 1);
    const w = lerp(root[1], 0.52, k) * (e < 1 ? lerp(tip[1] / 0.52, 1, e) : 1);
    return [t * length, (y * h) / 2, (z * w) / 2];
  };
  const stops = [0, 0.12, 0.84, 1];
  return (
    <group>
      {zs.flatMap((y) =>
        zs.flatMap((z) => stops.slice(1).map((t, i) => <Strut key={`c${y}${z}${t}`} from={corner(stops[i], y, z)} to={corner(t, y, z)} radius={0.028} material={mats.paint} />)),
      )}
      {Array.from({ length: bays }, (_, i) => {
        const a = i / bays;
        const b = (i + 1) / bays;
        const up = i % 2 ? 1 : -1;
        return (
          <group key={i}>
            {zs.map((z) => (
              <Strut key={`s${z}`} from={corner(a, up as 1 | -1, z)} to={corner(b, -up as 1 | -1, z)} radius={0.0125} material={mats.paint} />
            ))}
            {zs.map((y) => (
              <Strut key={`t${y}`} from={corner(a, y, up as 1 | -1)} to={corner(b, y, -up as 1 | -1)} radius={0.0115} material={mats.paint} />
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** Lattice jib on the boom head; the long version carries a tube with its own sheave. */
function Jib({ long }: { long: boolean }) {
  const mats = useMats();
  const tube = JIB.long - JIB.short;
  return (
    <group>
      <Lattice length={JIB.short} root={[0.5, 0.5]} tip={[0.3, 0.26]} bays={18} />
      <mesh geometry={geo.box(0.16, 0.36, 0.34, 0.02)} material={mats.paint} position={[JIB.short, 0, 0]} />
      {long && <mesh geometry={geo.cylZ(0.085, tube, 20)} material={mats.paint} position={[JIB.short + tube / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} />}
      <group position={[long ? JIB.long : JIB.short + 0.16, -0.06, 0]}>
        {zs.map((s) => (
          <mesh key={s} geometry={plate([[-0.2, -0.12, 0.03], [0.16, -0.16, 0.05], [0.18, 0.1, 0.05], [-0.2, 0.14, 0.03]], 0.02, { bevel: 0.005 })} material={mats.graphite} position={[0, 0, s * 0.08]} />
        ))}
        <mesh geometry={geo.cylZ(0.15, 0.05, 28)} material={mats.steel} />
        <mesh geometry={geo.cylY0(0.009, 1.3, 6)} material={mats.steel} position={[0.15, -1.3, 0]} />
        <mesh geometry={geo.cyl(0.09, 0.06, 0.26, 20)} material={mats.blackGloss} position={[0.15, -1.4, 0]} />
        <mesh geometry={geo.torus(0.075, 0.024, 4.4)} material={mats.blackGloss} position={[0.15, -1.6, 0]} rotation={[0, 0, 2.2]} />
      </group>
    </group>
  );
}

/** Where the jib travels: folded back along the right side of the base section. */
function StowedJib() {
  const mats = useMats();
  return (
    <group position={[9.0, -0.02, BOOM.sections[0][1] / 2 + 0.42]} rotation={[0, Math.PI, 0]}>
      <Lattice length={8.2} root={[0.34, 0.3]} tip={[0.3, 0.26]} bays={15} />
      {[1.6, 6.2].map((x) => (
        <Strut key={x} from={[x, 0, 0.1]} to={[x, 0, 0.44]} radius={0.03} material={mats.paint} />
      ))}
    </group>
  );
}

/** Hook block with six sheaves: striped cheeks, big forged hook. */
function Block({ sheaves }: { sheaves: RefObject<Group | null> }) {
  const mats = useMats();
  const cheek: Corner[] = [[-0.3, -0.06, 0.05], [0.3, -0.06, 0.05], [0.4, -0.34, 0.05], [0.3, -1.04, 0.07], [0.14, -1.14, 0.05], [-0.14, -1.14, 0.05], [-0.3, -1.04, 0.07], [-0.4, -0.34, 0.05]];
  const hookShape = plate(
    [
      [-0.07, 0.02], [0.07, 0.02], [0.08, -0.14, 0.05], [0.19, -0.3, 0.1], [0.24, -0.5, 0.16], [0.15, -0.7, 0.16], [-0.05, -0.78, 0.16], [-0.23, -0.68, 0.13], [-0.28, -0.5, 0.08], [-0.25, -0.43, 0.03],
      [-0.16, -0.5, 0.06], [-0.1, -0.6, 0.08], [0.0, -0.62, 0.08], [0.085, -0.53, 0.08], [0.075, -0.41, 0.08], [-0.03, -0.27, 0.08], [-0.075, -0.16, 0.06],
    ],
    0.14,
    { bevel: 0.042 },
  );
  return (
    <group>
      <group ref={sheaves} userData={PIVOT} position={[0, -0.36, 0]}>
        {[-2, -1, 0, 1, 2].map((j) => (
          <mesh key={j} geometry={geo.cylZ(0.23, 0.05, 32)} material={j % 2 ? mats.graphite : mats.steel} position={[0, 0, j * 0.075]} />
        ))}
      </group>
      <mesh geometry={geo.box(0.5, 0.34, 0.42, 0.04)} material={mats.graphite} position={[0, -0.9, 0]} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.23]}>
          <mesh geometry={plate(cheek, 0.05, { bevel: 0.012 })} material={mats.graphite} />
          <group position={[0, -0.6, s * 0.027]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <CanvasDecal id="stripes-block" width={0.7} height={0.94} px={512} draw={drawRedWhite} />
          </group>
          <mesh geometry={geo.cylZ(0.08, 0.08, 28)} material={mats.paint} position={[0, -0.36, 0]} />
          <mesh geometry={geo.cylZ(0.04, 0.1, 6)} material={mats.steel} position={[0, -0.36, 0]} />
        </group>
      ))}
      <mesh geometry={geo.cylY0(0.085, 0.16, 24)} material={mats.steel} position={[0, -1.26, 0]} />
      <mesh geometry={hookShape} material={mats.blackGloss} position={[0, -1.24, 0]} />
      <mesh geometry={geo.box(0.03, 0.28, 0.05, 0.008)} material={mats.steel} position={[-0.15, -1.56, 0]} rotation={[0, 0, -0.62]} />
    </group>
  );
}
