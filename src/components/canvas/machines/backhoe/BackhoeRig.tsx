import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import type { BackhoeSpec } from '../../../../data/machines';
import {
  armTip,
  BACKHOE_LINKS,
  DIPPER_LENGTH,
  dipperExtension,
  dipperState,
  easeDipper,
  LOADER_LINKS,
  loaderMaxLiftRad,
  loaderMinLiftRad,
} from '../../../../lib/kinematics';
import { clamp, DEG, dampFactor } from '../../../../lib/tracks';
import { transient, useExperienceStore } from '../../../../store/useExperienceStore';
import { circuitDrive, circuitPressure, globalUniforms, setEngineBay } from '../../../../shaders/uniforms';
import { frameDelta, joint } from '../../../../lib/stage';
import { PIVOT } from '../../batch/bakeRig';
import { RigBatch } from '../../batch/RigBatch';
import { arcPoints, geo, plate, type Corner } from '../../parts/geometry';
import { setLivery, useMats } from '../../parts/MachineMaterials';
import { HydraulicCylinder, cylinderLengths, type CylinderHandle } from '../../parts/HydraulicCylinder';
import { Hose } from '../../parts/Hose';
import { WheelSet } from '../../parts/WheelSet';
import { CanvasDecal, drawNameplate } from '../../parts/CanvasDecals';
import { Bolts, JointPin } from '../../parts/Details';
import { WorkingEnvelope, type EnvelopeHandle, type EnvelopeParams } from '../../effects/WorkingEnvelope';
import { EngineBay } from '../../engine/EngineBay';
import { ExhaustPlume } from '../../engine/ExhaustPlume';
import { groundState } from '../../Ground';
import { backhoeTracks, digPhaseIndex, sampleArm, type ArmPose } from './backhoeChoreography';
import { BackhoeBody } from './BackhoeBody';
import { linkOutline, LoaderBucket, RearTool } from './BackhoeTools';
import { AIR_CLEANER, backhoeLayout, STACK, STACK_HEIGHT } from './layout';
import { liftCylinder, loaderPose, LOADER_ARM, range, stroke, TIPPING, tippingPose, TOWER } from './linkage';
import { piece } from '../../explorer/piece';

/**
 * FORMA FBL 96 / FBL 100 — 4x4 backhoe loader, modelled on the 08/25 leaflet: cream body,
 * black linkage and buckets, silver wheels, full-width cab, and a side-shift rear end with
 * vertical stabilizer posts.
 *
 *   root: BackhoeBody (nothing in it moves)
 *   ├─ front axle   ← centrally pivoted (roll about X); wheels steer about Y
 *   ├─ loader arm   ← rotation.z = lift
 *   │   ├─ lever, knee links, tilt cylinders ← solved as a linkage (see linkage.ts)
 *   │   └─ loader bucket ← tilt (rollback / dump)
 *   ├─ stabilizer legs ← slide down inside the posts
 *   └─ king post    ← position.z, slides along the rear frame (0.90 m)
 *      └─ swing     ← rotation.y = π + slew
 *         └─ boom ← rot.z └─ dipper ← rot.z └─ inner dipper ← pos.x (extendible only)
 *                                              ├─ tipping lever + link
 *                                              └─ bucket / rock breaker ← rot.z
 */

const { footU, footV, boom: BOOM } = BACKHOE_LINKS;
const P0 = [LOADER_LINKS.pivotX, LOADER_LINKS.pivotY] as const;
const ARM = LOADER_LINKS.armLength;
const ARM_Z = 0.62;
const DIPPER_STROKE = DIPPER_LENGTH.extended - DIPPER_LENGTH.retracted;

/** Cylinder mounts of the backhoe, in the space of the part they sit on. */
const MOUNT = {
  boomBase: [0.153, 0.954], // swing
  boomRod: [0.66, 0.4], // boom
  dipperBase: [0.78, 0.56], // boom
  dipperRod: [-0.467, 0.07], // dipper
  bucketBase: [0.4, 0.36], // inner dipper
} as const;

const zs = [1, -1] as const;
const vA = new Vector3();
const vB = new Vector3();
const at = (v: Vector3, p: readonly [number, number], z = 0) => v.set(p[0], p[1], z);

const LOADER_ARM_OUTLINE: Corner[] = [
  ...arcPoints(0, 0, 0.115, 120, 262, 8),
  [0.4, 0.02, 0.1],
  [0.8, 0.15, 0.12],
  [1.08, 0.23, 0.12],
  [1.3, 0.16, 0.1],
  [1.41, 0.0, 0.06],
  ...arcPoints(1.522, 0.045, 0.095, 205, 335, 6),
  [1.68, 0.07, 0.08],
  [1.95, 0.015, 0.2],
  [2.36, -0.09, 0.1],
  ...arcPoints(ARM, 0, 0.1, -105, 80, 8),
  [2.3, 0.17, 0.15],
  [1.75, 0.37, 0.25],
  [1.28, 0.555, 0.15],
  [1.05, 0.6, 0.12],
  [0.86, 0.545, 0.12],
  [0.42, 0.34, 0.25],
];

const BOOM_OUTLINE: Corner[] = [
  ...arcPoints(0, 0, 0.12, 130, 270, 8),
  [0.4, -0.085, 0.2],
  [1.27, -0.08, 0.3],
  [2.05, -0.1, 0.1],
  ...arcPoints(BOOM, 0, 0.115, -100, 80, 8),
  [2.1, 0.15, 0.1],
  [1.6, 0.25, 0.3],
  [1.14, 0.35, 0.2],
  [0.93, 0.48, 0.08],
  ...arcPoints(MOUNT.dipperBase[0], MOUNT.dipperBase[1], 0.085, 0, 150, 6),
  [0.5, 0.5, 0.15],
  [0.24, 0.32, 0.15],
];

/** Dipper side outline up to `end`; the tail carries the cylinder pin. */
const dipperOutline = (end: number, drop: number): Corner[] => [
  ...arcPoints(MOUNT.dipperRod[0], MOUNT.dipperRod[1], 0.075, 100, 262, 6),
  [-0.28, 0.0, 0.06],
  ...arcPoints(0, 0, 0.115, 215, 285, 4),
  [0.4, -0.075, 0.2],
  [end - 0.05, -0.085, 0.02],
  [end, -0.07, 0.04],
  [end, 0.1 + drop, 0.04],
  [end - 0.35, 0.2 + drop, 0.12],
  [1.0, 0.31, 0.3],
  [0.5, 0.41, 0.3],
  [0.15, 0.44, 0.25],
  [-0.16, 0.39, 0.2],
];

export default function BackhoeRig({ spec }: { spec: BackhoeSpec }) {
  const mats = useMats();
  const tool = useExperienceStore((s) => s.attachments.backhoeTool);
  const loaderTool = useExperienceStore((s) => s.attachments.loaderTool);
  const coupler = useExperienceStore((s) => s.attachments.quickCoupler);
  const sunVisor = useExperienceStore((s) => s.attachments.sunVisor);
  const beacon = useExperienceStore((s) => s.attachments.beacon);
  const heavyTyres = useExperienceStore((s) => s.attachments.heavyDutyTyres);
  const acCabin = useExperienceStore((s) => s.attachments.acCabin);
  const telematics = useExperienceStore((s) => s.attachments.telematics);
  // Only the change between the fixed and the extendible dipper swaps parts.
  const fixedDipper = useExperienceStore((s) => s.dipper === 'standard');

  const D = spec.dimensions;
  const tracks = useMemo(() => backhoeTracks(spec), [spec]);
  const L = useMemo(() => backhoeLayout(spec, heavyTyres), [spec, heavyTyres]);
  const dippers = useMemo(
    () => ({ standard: dipperState(spec, 'standard'), retracted: dipperState(spec, 'retracted'), extended: dipperState(spec, 'extended') }),
    [spec],
  );
  /** Length the dipper is modelled at; the inner section slides out from there. */
  const modelled = fixedDipper ? DIPPER_LENGTH.standard : DIPPER_LENGTH.retracted;

  // Cylinder sizes follow from the strokes the linkages really make.
  const CYL = useMemo(() => {
    const size = (pairs: Parameters<typeof stroke>[0]) => {
      const { min, max } = stroke(pairs);
      return cylinderLengths(min, max);
    };
    const lo = loaderMinLiftRad() / DEG;
    const hi = loaderMaxLiftRad(spec) / DEG;
    const turn = ([x, y]: readonly [number, number], a: number, ox: number, oy: number) => [ox + x * Math.cos(a) - y * Math.sin(a), oy + x * Math.sin(a) + y * Math.cos(a)] as const;
    return {
      lift: size(range(lo, hi).map((a) => liftCylinder(a))),
      tilt: size(
        range(lo, hi, 10).flatMap((a) =>
          range(-45, 44, 10).map((b) => {
            const p = loaderPose(a, b);
            return [p.leverTop, p.knee] as [typeof p.leverTop, typeof p.knee];
          }),
        ),
      ),
      boom: size(range(-72, 88).map((a) => [MOUNT.boomBase, turn(MOUNT.boomRod, a, footU, footV)])),
      dipper: size(range(-165, 10).map((a) => [MOUNT.dipperBase, turn(MOUNT.dipperRod, a, BOOM, 0)])),
      bucket: size(range(-145, 42).map((a) => [MOUNT.bucketBase, tippingPose(DIPPER_LENGTH.standard, a).knee])),
      swing: cylinderLengths(0.36, 0.62),
    };
  }, [spec]);

  // Refs
  const frontAxle = useRef<Group>(null);
  const steered = useRef<(Group | null)[]>([]);
  const loaderArm = useRef<Group>(null);
  const lever = useRef<Group>(null);
  const rod = useRef<Group>(null);
  const armLink = useRef<Group>(null);
  const kneeLink = useRef<Group>(null);
  const loaderBucket = useRef<Group>(null);
  const legs = useRef<Group>(null);
  const kingPost = useRef<Group>(null);
  const swing = useRef<Group>(null);
  const boom = useRef<Group>(null);
  const dipper = useRef<Group>(null);
  const innerDipper = useRef<Group>(null);
  const tipLever = useRef<Group>(null);
  const tipLink = useRef<Group>(null);
  const bucket = useRef<Group>(null);
  const liftCyl = useRef<(CylinderHandle | null)[]>([]);
  const tiltCyl = useRef<(CylinderHandle | null)[]>([]);
  const swingCyl = useRef<(CylinderHandle | null)[]>([]);
  const boomCyl = useRef<CylinderHandle>(null);
  const dipperCyl = useRef<CylinderHandle>(null);
  const bucketCyl = useRef<CylinderHandle>(null);
  const envelope = useRef<EnvelopeHandle>(null);

  const pose = useRef({
    arm: { boom: 80 * DEG, dipper: -80 * DEG, rel: -60 * DEG } as ArmPose,
    slew: 90 * DEG,
    shift: 0,
    lift: 0,
    tilt: 0,
    stab: 0,
    steer: 0,
    axleRoll: 0,
    roll: 0,
    dip: dipperState(spec, 'standard'),
    env: 0,
    envReveal: 0,
    first: true,
  });
  const prev = useRef({ boom: 0, dipper: 0, rel: 0, slew: 0, shift: 0, lift: 0, tilt: 0, stab: 0, steer: 0, len: 0 });
  const armTarget = useRef<ArmPose>({ boom: 0, dipper: 0, rel: 0 });

  useEffect(() => {
    setLivery('fbl');
    globalUniforms.uBpScanMin.value = L.slewX - 0.6;
    globalUniforms.uBpScanMax.value = L.frontX + 2.3;
    // Opens the hood and, on the near side, whatever of the loader stands in front of it.
    setEngineBay([-0.36, 0.74, -0.47], [1.36, 2.14, 1.2], -1, 2);
  }, [L]);

  // Envelope: dig plane, u outward from the slew centre (group rotated by π).
  const env = useMemo(() => {
    const shown = fixedDipper ? (['standard'] as const) : (['retracted', 'extended'] as const);
    const params: EnvelopeParams = {
      pivot: [footU, footV],
      rMin: 1.2,
      rMax: BOOM + Math.max(...shown.map((m) => dippers[m].lengthM + dippers[m].bucketM)),
      aMin: -100 * DEG,
      aMax: 80 * DEG,
      vLines: shown.map((m) => dippers[m].reachGround),
      hLines: shown.flatMap((m) => [-dippers[m].digDepth, dippers[m].pinV + dippers[m].bucketM]),
    };
    return { params, origin: [-0.6, -6.2] as const, size: [8.2, 13.4] as const };
  }, [dippers, fixedDipper]);

  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const p = pose.current;
    const pv = prev.current;
    const cf = transient.cf;
    const snap = transient.snapThisFrame || p.first;
    p.first = false;
    const k = snap ? 1 : dampFactor(5.5, dt);
    const now = (name: keyof typeof tracks) => joint(name, tracks[name], cf);

    // The extendible dipper only slides out to dig; it travels retracted.
    const chosen = useExperienceStore.getState().dipper;
    const mode = chosen === 'extended' && (cf < 2 || cf > 2.9) ? 'retracted' : chosen;
    easeDipper(p.dip, dippers[mode], snap ? 1 : dampFactor(3, dt));
    const len = p.dip.lengthM;
    const target = sampleArm(cf, p.dip, armTarget.current);
    p.arm.boom += (target.boom - p.arm.boom) * k;
    p.arm.dipper += (target.dipper - p.arm.dipper) * k;
    p.arm.rel += (target.rel - p.arm.rel) * k;
    p.slew += (now('slew') * DEG - p.slew) * k;
    p.shift += (now('kingPost') - p.shift) * k;
    p.lift += (now('loaderLift') * DEG - p.lift) * k;
    p.tilt += (now('loaderBucket') * DEG - p.tilt) * k;
    p.stab += (now('stabilizer') - p.stab) * k;
    p.steer += (now('steer') * DEG - p.steer) * k;
    p.axleRoll += (now('axleRoll') * DEG - p.axleRoll) * k;
    p.roll += (now('roll') - p.roll) * k;
    p.env += (now('envelope') - p.env) * k;
    p.envReveal += (now('envelopeReveal') - p.envReveal) * k;
    groundState.opacity = now('groundOpacity');

    // ── loader linkage ───────────────────────────────────────────────────
    const J = loaderPose(p.lift, p.tilt);
    if (loaderArm.current) loaderArm.current.rotation.z = p.lift;
    if (loaderBucket.current) loaderBucket.current.rotation.z = p.tilt - p.lift;
    if (lever.current) lever.current.rotation.z = J.leverAngle;
    if (armLink.current) armLink.current.rotation.z = Math.atan2(J.knee[1] - LOADER_ARM.link[1], J.knee[0] - LOADER_ARM.link[0]);
    if (kneeLink.current) {
      kneeLink.current.position.set(J.knee[0], J.knee[1], 0);
      kneeLink.current.rotation.z = Math.atan2(J.lug[1] - J.knee[1], J.lug[0] - J.knee[0]);
    }
    if (rod.current) {
      // The rod starts on the tower, so turn the lever's lower pin back into machine axes.
      const x = J.leverBottom[0] * Math.cos(p.lift) - J.leverBottom[1] * Math.sin(p.lift);
      const y = J.leverBottom[0] * Math.sin(p.lift) + J.leverBottom[1] * Math.cos(p.lift);
      rod.current.rotation.z = Math.atan2(y - TOWER.rod[1], x - TOWER.rod[0]);
    }
    const [liftBase, liftRod] = liftCylinder(p.lift);
    zs.forEach((s, i) => {
      tiltCyl.current[i]?.set(at(vA, J.leverTop, s * ARM_Z), at(vB, J.knee, s * ARM_Z));
      liftCyl.current[i]?.set(vA.set(P0[0] + liftBase[0], P0[1] + liftBase[1], s * ARM_Z), vB.set(P0[0] + liftRod[0], P0[1] + liftRod[1], s * ARM_Z));
    });

    // ── front axle: oscillation + steering hubs ──────────────────────────
    if (frontAxle.current) frontAxle.current.rotation.x = p.axleRoll;
    steered.current.forEach((g) => g && (g.rotation.y = p.steer));

    // ── stabilizers, king post ───────────────────────────────────────────
    if (legs.current) legs.current.position.y = -0.31 * p.stab;
    if (kingPost.current) kingPost.current.position.z = p.shift;

    // ── backhoe arm ──────────────────────────────────────────────────────
    const a = p.arm;
    if (swing.current) swing.current.rotation.y = Math.PI + p.slew;
    if (boom.current) boom.current.rotation.z = a.boom;
    if (dipper.current) dipper.current.rotation.z = a.dipper - a.boom;
    if (innerDipper.current) innerDipper.current.position.x = len - modelled;
    if (bucket.current) bucket.current.rotation.z = a.rel;
    const K = tippingPose(modelled, a.rel);
    if (tipLever.current) tipLever.current.rotation.z = Math.atan2(K.knee[1] - K.pivot[1], K.knee[0] - K.pivot[0]);
    if (tipLink.current) {
      tipLink.current.position.set(K.knee[0], K.knee[1], 0);
      tipLink.current.rotation.z = Math.atan2(K.lug[1] - K.knee[1], K.lug[0] - K.knee[0]);
    }

    // Swing cylinders: carriage → ear on the swing post (king post space). The post turns
    // about Y, so an ear at ±z moves along x = ±r·sin(slew).
    swingCyl.current.forEach((h, i) => {
      const s = i === 0 ? 1 : -1;
      h?.set(vA.set(0.14, 1.04, s * 0.5), vB.set(s * 0.17 * Math.sin(p.slew), 1.04, s * 0.17 * Math.cos(p.slew)));
    });
    const cb = Math.cos(a.boom);
    const sb = Math.sin(a.boom);
    boomCyl.current?.set(at(vA, MOUNT.boomBase), vB.set(footU + MOUNT.boomRod[0] * cb - MOUNT.boomRod[1] * sb, footV + MOUNT.boomRod[0] * sb + MOUNT.boomRod[1] * cb, 0));
    const dr = a.dipper - a.boom;
    dipperCyl.current?.set(
      at(vA, MOUNT.dipperBase),
      vB.set(BOOM + MOUNT.dipperRod[0] * Math.cos(dr) - MOUNT.dipperRod[1] * Math.sin(dr), MOUNT.dipperRod[0] * Math.sin(dr) + MOUNT.dipperRod[1] * Math.cos(dr), 0),
    );
    bucketCyl.current?.set(at(vA, MOUNT.bucketBase), at(vB, K.knee));

    // ── hydraulics ──────────────────────────────────────────────────────
    const inv = snap ? 0 : 1 / Math.max(dt, 1e-3);
    const vel = (cur: number, old: number, scale: number) => clamp(((cur - old) * inv) / scale, -1, 1);
    const vBoom = vel(a.boom, pv.boom, 45 * DEG);
    const vDip = vel(a.dipper, pv.dipper, 60 * DEG);
    const vBkt = vel(a.rel, pv.rel, 80 * DEG);
    const vSlew = vel(p.slew, pv.slew, 60 * DEG);
    const vShift = vel(p.shift, pv.shift, 0.6);
    const vLift = vel(p.lift, pv.lift, 40 * DEG);
    const vTilt = vel(p.tilt, pv.tilt, 60 * DEG);
    const vStab = vel(p.stab, pv.stab, 1.2);
    const vSteer = vel(p.steer, pv.steer, 60 * DEG);
    const vExt = vel(len, pv.len, 0.6 * DIPPER_STROKE);
    const stronger = (x: number, y: number) => (Math.abs(x) > Math.abs(y) ? x : y);
    const drive = (id: keyof typeof circuitDrive, velocity: number, load: number) => {
      circuitDrive[id].velocity = velocity;
      circuitDrive[id].load = load;
    };
    drive('boom', vBoom, 0.3);
    drive('dipper', stronger(vDip, vExt), 0.25);
    drive('bucket', vBkt, 0.2);
    drive('slew', stronger(vSlew, vShift), 0.1);
    drive('loader', stronger(vLift, vTilt), 0.3);
    drive('support', vStab, 0.05 + 0.25 * p.stab);
    drive('steering', vSteer, 0.08);
    drive('supply', Math.max(...[vBoom, vDip, vBkt, vSlew, vShift, vLift, vTilt, vStab, vSteer].map(Math.abs)), 0.3);
    Object.assign(pv, { boom: a.boom, dipper: a.dipper, rel: a.rel, slew: p.slew, shift: p.shift, lift: p.lift, tilt: p.tilt, stab: p.stab, steer: p.steer, len });

    // ── telemetry ───────────────────────────────────────────────────────
    const tip = armTip({ boom: a.boom, dipper: a.dipper, bucket: a.dipper + a.rel }, p.dip);
    const t = transient.telemetry;
    t.loaderPinHeightM = P0[1] + ARM * Math.sin(p.lift);
    t.loaderBucketDeg = p.tilt / DEG;
    t.tipReachM = tip.u;
    t.tipElevationM = tip.v;
    t.slewDeg = p.slew / DEG;
    t.kingPostM = p.shift + spec.excavator.kingPostTravelM / 2;
    t.dipperExtPct = dipperExtension(len) * 100;
    t.steerDeg = p.steer / DEG;
    t.supportPct = p.stab * 100;
    const maxP = Math.max(...(['boom', 'dipper', 'bucket', 'loader', 'slew', 'support'] as const).map(circuitPressure));
    t.pressurePct = maxP * 100;
    t.pressureBar = maxP * spec.hydraulics.reliefPressureBar;
    t.flowDir = Math.abs(vBoom) < 0.03 ? 0 : Math.sign(vBoom);
    t.digPhase = digPhaseIndex(cf);

    const du = tip.u - footU;
    const dv = tip.v - footV;
    envelope.current?.update({
      rCur: Math.hypot(du, dv),
      aCur: Math.atan2(dv, du),
      tipU: tip.u,
      tipV: tip.v,
      reveal: p.envReveal,
      opacity: p.env * (1 - Math.min(1, Math.abs(p.slew) / (40 * DEG))),
      activeVLine: !fixedDipper && dipperExtension(len) > 0.5 ? 1 : 0,
    });
  });

  const getRoll = () => pose.current.roll;
  const fT = L.frontTyre;
  const rT = L.rearTyre;
  const dipperEnd = fixedDipper ? DIPPER_LENGTH.standard - 0.02 : 1.62;

  return (
    <>
      <ExhaustPlume origin={[STACK[0], STACK[1] + STACK_HEIGHT + 0.09, STACK[2] - 0.2]} direction={[0, 0.5, -1]} />
      <RigBatch>
        <BackhoeBody spec={spec} L={L} options={{ acCabin, telematics, beacon, sunVisor }} />
        <EngineBay position={[0.53, 0.76, 0]} scale={0.74} facing={1} stack={{ base: STACK, height: STACK_HEIGHT, bend: 0 }} airCleaner={AIR_CLEANER} ats={false} />

        {/* ═════════════ WHEELS AND AXLES ═════════════ */}
        <group userData={piece('wheels:rear')}>
          <WheelSet wheels={zs.map((s) => ({ x: L.rearX, y: L.rearWheelY, z: s * (D.trackRearM / 2), mirror: s < 0 }))} diameter={rT.diameterM} width={rT.widthM} pattern="traction" getRoll={getRoll} />
        </group>
        <group ref={frontAxle} userData={{ ...PIVOT, piece: 'axles:front' }} position={[L.frontX, L.Rf, 0]}>
          <mesh geometry={plate([[-0.75, -0.06, 0.05], [-0.2, -0.13, 0.1], [0.2, -0.13, 0.1], [0.75, -0.06, 0.05], [0.75, 0.06, 0.05], [0.2, 0.12, 0.1], [-0.2, 0.12, 0.1], [-0.75, 0.06, 0.05]], 0.2, { bevel: 0.03 })} material={mats.graphite} rotation={[0, Math.PI / 2, 0]} />
          <mesh geometry={geo.sphere(0.17, 24)} material={mats.graphite} />
          <mesh geometry={geo.cylZ(0.09, 0.42, 24)} material={mats.steel} rotation={[0, Math.PI / 2, 0]} />
          {zs.map((s, i) => (
            <group key={s} ref={(el) => void (steered.current[i] = el)} userData={{ ...PIVOT, piece: 'wheels:front' }} position={[0, 0, s * (D.trackFrontM / 2)]}>
              <mesh geometry={geo.cylZ(0.15, 0.2, 24)} material={mats.graphite} position={[0, 0, -s * 0.16]} />
              <WheelSet wheels={[{ x: 0, y: 0, z: 0, mirror: s < 0 }]} diameter={fT.diameterM} width={fT.widthM} pattern="traction" getRoll={getRoll} />
            </group>
          ))}
        </group>

        {/* ═════════════ LOADER ═════════════ */}
        <group ref={loaderArm} userData={{ ...PIVOT, piece: 'loader:arms' }} position={[P0[0], P0[1], 0]}>
          {zs.map((s) => (
            <group key={s} position={[0, 0, s * ARM_Z]}>
              <mesh geometry={plate(LOADER_ARM_OUTLINE, 0.11, { bevel: 0.014 })} material={mats.paint} />
              {/* cast plate with lightening pockets around the lift pin */}
              <mesh geometry={plate([[1.3, 0.2, 0.06], [1.42, 0.02, 0.06], [1.6, 0.0, 0.08], [1.83, 0.1, 0.08], [1.78, 0.26, 0.1], [1.56, 0.38, 0.12], [1.36, 0.36, 0.08]], 0.135, { bevel: 0.01 })} material={mats.paint} />
              {([[1.42, 0.29], [1.53, 0.3], [1.64, 0.26], [1.73, 0.18]] as const).map(([x, y]) => (
                <mesh key={x} geometry={geo.cylZ(0.034, 0.139, 20)} material={mats.paint} position={[x, y, 0]} />
              ))}
              <mesh geometry={geo.box(0.085, 0.06, 0.004, 0)} material={mats.reflector} position={[1.5, 0.175, s * 0.07]} rotation={[0, 0, 0.5]} />
              <group position={[0.5, 0.205, s * 0.0575]} rotation={[0, s > 0 ? 0 : Math.PI, s * 0.36]}>
                <CanvasDecal id={`plate-fbl100-${s}`} width={0.64} height={0.185} draw={drawNameplate('FBL 100', s > 0)} />
              </group>
              <JointPin width={0.19} radius={0.05} />
              <JointPin position={[LOADER_ARM.liftRod[0], LOADER_ARM.liftRod[1], 0]} width={0.2} radius={0.042} />
              <Bolts material={mats.paint} at={[[0.86, 0.4, s * 0.06], [1.95, 0.2, s * 0.06], [2.25, 0.09, s * 0.06]]} radius={0.018} />
            </group>
          ))}
          <mesh geometry={geo.cylZ(0.085, ARM_Z * 2, 32)} material={mats.paint} position={[1.72, 0.17, 0]} />

          {/* black lever pair, turned by the rod from the tower */}
          <group ref={lever} userData={PIVOT} position={[LOADER_ARM.lever[0], LOADER_ARM.lever[1], 0]}>
            {zs.map((s) => (
              <group key={s} position={[0, 0, s * ARM_Z]}>
                {[-0.083, 0.083].map((o) => (
                  <mesh key={o} geometry={plate([...arcPoints(0, LOADER_ARM.leverTop, 0.07, 0, 180, 8), [-0.1, 0.1, 0.1], [-0.1, -0.08, 0.1], ...arcPoints(0, -LOADER_ARM.leverBottom, 0.065, 180, 360, 8), [0.085, -0.1, 0.1], [0.075, 0.1, 0.1]], 0.028, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, o]} />
                ))}
                <JointPin width={0.22} radius={0.04} boss="blackGloss" />
                <JointPin position={[0, LOADER_ARM.leverTop, 0]} width={0.21} radius={0.03} boss="blackGloss" />
                <JointPin position={[0, -LOADER_ARM.leverBottom, 0]} width={0.21} radius={0.03} boss="blackGloss" />
              </group>
            ))}
          </group>
          <group ref={armLink} userData={PIVOT} position={[LOADER_ARM.link[0], LOADER_ARM.link[1], 0]}>
            {zs.flatMap((s) =>
              [-0.072, 0.072].map((o) => <mesh key={`${s}${o}`} geometry={plate(linkOutline(LOADER_ARM.linkLength, 0.05, 0.055, 0.032), 0.024, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, s * ARM_Z + o]} />),
            )}
            {zs.map((s) => (
              <JointPin key={s} position={[0, 0, s * ARM_Z]} width={0.18} radius={0.026} boss="blackGloss" />
            ))}
          </group>
          <group ref={kneeLink} userData={PIVOT}>
            {zs.map((s) => (
              <group key={s} position={[0, 0, s * ARM_Z]}>
                {[-0.045, 0.045].map((o) => (
                  <mesh key={o} geometry={plate(linkOutline(LOADER_ARM.bucketLink, 0.055, 0.05, 0.034), 0.024, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, o]} />
                ))}
                <JointPin width={0.2} radius={0.03} boss="blackGloss" />
              </group>
            ))}
          </group>
          {zs.map((s, i) => (
            <HydraulicCylinder key={s} ref={(h) => void (tiltCyl.current[i] = h)} radius={0.052} barrelLength={CYL.tilt.barrelLength} rodLength={CYL.tilt.rodLength} circuit="loader" />
          ))}
          {zs.map((s) => (
            <Hose key={`ah${s}`} circuit="loader" radius={0.014} points={[[0, 0.08, s * 0.54], [0.45, 0.4, s * 0.55], [0.85, 0.62, s * 0.55], [1.05, 0.7, s * 0.58]]} />
          ))}
          <group ref={loaderBucket} userData={{ ...PIVOT, piece: 'loader:bucket' }} position={[ARM, 0, 0]}>
            <LoaderBucket width={D.widthOverBucketM} tool={loaderTool} armZ={ARM_Z} />
          </group>
        </group>
        <group ref={rod} userData={{ ...PIVOT, piece: 'loader:rods' }} position={[P0[0] + TOWER.rod[0], P0[1] + TOWER.rod[1], 0]}>
          {zs.map((s) => (
            <mesh key={s} geometry={geo.cyl(0.034, 0.034, LOADER_ARM.rodLength, 20)} material={mats.blackGloss} position={[LOADER_ARM.rodLength / 2, 0, s * ARM_Z]} rotation={[0, 0, Math.PI / 2]} />
          ))}
        </group>
        <group userData={piece('loader:lift-cylinders')}>
          {zs.map((s, i) => (
            <HydraulicCylinder key={`lc${s}`} ref={(h) => void (liftCyl.current[i] = h)} radius={0.06} barrelLength={CYL.lift.barrelLength} rodLength={CYL.lift.rodLength} circuit="loader" />
          ))}
        </group>

        {/* ═════════════ STABILIZER LEGS ═════════════ */}
        <group ref={legs} userData={{ ...PIVOT, piece: 'stabilizers:legs' }}>
          {zs.map((s) => (
            <group key={s} position={[L.stabX, 0, s * L.stabZ]}>
              <mesh geometry={geo.box(0.15, 1.0, 0.17, 0.02)} material={mats.paint} position={[0, 0.88, 0]} />
              <mesh geometry={geo.sphere(0.05, 16)} material={mats.steel} position={[0, 0.375, 0]} />
              <mesh geometry={plate([[-0.19, -0.03, 0.02], [0.19, -0.03, 0.02], [0.13, 0.035, 0.02], [-0.13, 0.035, 0.02]], 0.32, { bevel: 0.01 })} material={mats.graphite} position={[0, 0.34, 0]} />
            </group>
          ))}
        </group>

        <group userData={piece('hydraulics:lines')}>
          {/* ═════════════ HOSES (chassis) ═════════════ */}
          <Hose circuit="supply" radius={0.026} points={[[0.5, 0.9, 0.05], [0.0, 1.02, -0.22], [-0.5, 1.06, -0.26]]} />
          <Hose circuit="supply" radius={0.026} points={[[-0.5, 1.06, -0.26], [-1.1, 1.16, -0.28], [-1.75, 1.3, -0.16], [L.frameX + 0.06, 1.5, 0]]} />
          {zs.map((s) => (
            <group key={`ch${s}`}>
              <Hose circuit="loader" radius={0.018} points={[[-0.5, 1.06, -0.26], [-0.2, 1.08, s * 0.36], [0.02, 1.14, s * 0.56], [P0[0] + TOWER.lift[0], P0[1] + TOWER.lift[1] + 0.05, s * 0.6]]} />
              <Hose circuit="loader" radius={0.014} points={[[0.02, 1.14, s * 0.56], [0.06, 1.5, s * 0.5], [P0[0], P0[1] + 0.08, s * 0.54]]} />
              <Hose circuit="support" radius={0.016} points={[[L.frameX + 0.06, 1.5, 0], [L.frameX + 0.08, 1.56, s * 0.4], [L.stabX + 0.06, 1.62, s * 0.8], [L.stabX, 1.62, s * L.stabZ]]} />
            </group>
          ))}
          <Hose circuit="steering" radius={0.018} points={[[-0.5, 1.06, -0.26], [0.3, 0.8, -0.24], [L.frontX - 0.1, L.Rf + 0.16, -0.1]]} />
        </group>

        {/* ═════════════ KING POST, SWING FRAME, ARM ═════════════ */}
        <group ref={kingPost} userData={{ ...PIVOT, piece: 'backhoe:king-post' }} position={[L.slewX, 0, 0]}>
          {/* carriage clamped on the two rails */}
          <mesh geometry={plate([[0.02, 0.6, 0.03], [0.13, 0.62, 0.02], [0.13, 1.5, 0.02], [0.02, 1.52, 0.03], [-0.02, 1.2, 0.04], [-0.02, 0.9, 0.04]], 0.58, { bevel: 0.016 })} material={mats.paint} />
          {[0.74, 1.36].map((y) =>
            zs.map((s) => (
              <group key={`${y}${s}`}>
                <mesh geometry={geo.box(0.12, 0.2, 0.12, 0.02)} material={mats.graphite} position={[0.13, y, s * 0.24]} />
                <Bolts axis="x" at={[[0.0, y + 0.05, s * 0.24], [0.0, y - 0.05, s * 0.24]]} radius={0.018} />
              </group>
            )),
          )}
          {[0.74, 1.3].map((y) => (
            <group key={`kp${y}`}>
              <mesh geometry={geo.cylY0(0.125, 0.15, 32)} material={mats.paint} position={[0, y - 0.075, 0]} />
              <mesh geometry={geo.box(0.14, 0.13, 0.24, 0.02)} material={mats.paint} position={[0.06, y, 0]} />
              <mesh geometry={geo.cylY0(0.06, 0.2, 24)} material={mats.steel} position={[0, y - 0.1, 0]} />
            </group>
          ))}
          {zs.map((s, i) => (
            <HydraulicCylinder key={s} ref={(h) => void (swingCyl.current[i] = h)} radius={0.05} barrelLength={CYL.swing.barrelLength} rodLength={CYL.swing.rodLength} circuit="slew" />
          ))}
          <Hose circuit="slew" radius={0.016} points={[[0.16, 1.54, 0], [0.18, 1.3, 0.24], [0.14, 1.08, 0.46]]} />
          <Hose circuit="slew" radius={0.016} points={[[0.16, 1.54, 0], [0.18, 1.3, -0.24], [0.14, 1.08, -0.46]]} />
          <Hose circuit="supply" radius={0.022} points={[[0.28, 1.5, 0], [0.22, 1.6, 0.02], [0.08, 1.58, 0], [0, 1.46, 0]]} />

          <group ref={swing} userData={PIVOT} rotation={[0, Math.PI, 0]}>
            {/* swing casting: two cheeks around the boom foot */}
            {zs.map((s) => (
              <mesh
                key={s}
                geometry={plate([[-0.1, 0.66, 0.04], [0.24, 0.66, 0.06], ...arcPoints(footU, footV, 0.13, -70, 100, 8), [0.22, 1.02, 0.08], [0.2, 1.08, 0.05], [0.1, 1.28, 0.05], [-0.1, 1.32, 0.05]], 0.06, { bevel: 0.012 })}
                material={mats.paint}
                position={[0, 0, s * 0.165]}
              />
            ))}
            <mesh geometry={geo.box(0.16, 0.26, 0.3, 0.04)} material={mats.paint} position={[0.0, 1.02, 0]} />
            <mesh geometry={geo.cylY0(0.11, 0.3, 28)} material={mats.paint} position={[0, 0.87, 0]} />
            {zs.map((s) => (
              <mesh key={`ear${s}`} geometry={geo.box(0.1, 0.07, 0.1, 0.02)} material={mats.graphite} position={[0, 1.04, s * 0.16]} />
            ))}
            <JointPin position={[footU, footV, 0]} width={0.42} radius={0.055} />
            <JointPin position={[MOUNT.boomBase[0], MOUNT.boomBase[1], 0]} width={0.41} radius={0.036} />
            <Hose circuit="boom" radius={0.016} points={[[0, 1.46, 0], [0.1, 1.3, 0.1], [MOUNT.boomBase[0], MOUNT.boomBase[1] + 0.08, 0.08]]} />
            <Hose circuit="dipper" radius={0.018} points={[[0, 1.46, 0], [-0.02, 1.3, 0.14], [0.1, 1.0, 0.145], [footU, footV, 0.13]]} />
            <Hose circuit="bucket" radius={0.018} points={[[0, 1.46, 0], [-0.02, 1.3, -0.14], [0.1, 1.0, -0.145], [footU, footV, -0.13]]} />
            <HydraulicCylinder ref={boomCyl} radius={0.07} barrelLength={CYL.boom.barrelLength} rodLength={CYL.boom.rodLength} circuit="boom" />

            <group ref={boom} userData={{ ...PIVOT, piece: 'backhoe:boom' }} position={[footU, footV, 0]}>
              <mesh geometry={plate(BOOM_OUTLINE, 0.23, { bevel: 0.016 })} material={mats.paint} />
              {/* pressed ribs along the curved heel, as on the drawing */}
              {([[0.18, 0.1], [0.36, 0.23], [0.53, 0.37]] as const).map(([x, y]) => (
                <mesh key={x} geometry={geo.cylZ(0.048, 0.242, 24)} material={mats.paint} position={[x, y, 0]} />
              ))}
              {zs.map((s) => (
                <group key={s}>
                  <group position={[1.28, 0.1, s * 0.118]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
                    <CanvasDecal id={`plate-forma-${s}`} width={0.78} height={0.225} draw={drawNameplate(null, s < 0)} />
                  </group>
                  <mesh geometry={geo.box(0.03, 0.03, 0.06, 0.01)} material={mats.trim} position={[1.62, 0.27, s * 0.12]} />
                </group>
              ))}
              <JointPin position={[MOUNT.boomRod[0], MOUNT.boomRod[1], 0]} width={0.27} radius={0.034} />
              <JointPin position={[MOUNT.dipperBase[0], MOUNT.dipperBase[1], 0]} width={0.29} radius={0.034} />
              <JointPin position={[1.74, 0.07, 0]} width={0.27} radius={0.03} />
              <Hose circuit="dipper" radius={0.016} points={[[0, 0, 0.13], [0.3, 0.34, 0.135], [0.62, 0.6, 0.12], [MOUNT.dipperBase[0] + 0.12, MOUNT.dipperBase[1] + 0.06, 0.06]]} />
              <Hose circuit="bucket" radius={0.016} points={[[0, 0, -0.13], [0.3, 0.36, -0.135], [0.9, 0.5, -0.135], [1.6, 0.29, -0.13], [2.15, 0.17, -0.15], [BOOM, 0, -0.17]]} />
              <HydraulicCylinder ref={dipperCyl} radius={0.062} barrelLength={CYL.dipper.barrelLength} rodLength={CYL.dipper.rodLength} circuit="dipper" />

              <group ref={dipper} userData={{ ...PIVOT, piece: 'backhoe:dipper' }} position={[BOOM, 0, 0]}>
                <mesh geometry={plate(dipperOutline(dipperEnd, fixedDipper ? 0 : 0.05), fixedDipper ? 0.19 : 0.22, { bevel: 0.016 })} material={mats.paint} />
                {!fixedDipper && <mesh geometry={geo.box(0.06, 0.27, 0.26, 0.014)} material={mats.graphite} position={[1.6, 0.035, 0]} />}
                <JointPin width={0.34} radius={0.055} />
                <JointPin position={[MOUNT.dipperRod[0], MOUNT.dipperRod[1], 0]} width={0.27} radius={0.034} />
                {zs.map((s) => (
                  <group key={s} position={[1.18, 0.1, s * (fixedDipper ? 0.0985 : 0.1135)]} rotation={[0, s > 0 ? 0 : Math.PI, s * -0.1]}>
                    <CanvasDecal id={`plate-fbl100-${-s}`} width={0.6} height={0.173} draw={drawNameplate('FBL 100', s < 0)} />
                  </group>
                ))}
                <Hose circuit="bucket" radius={0.016} points={[[0, 0, -0.17], [0.0, 0.34, -0.17], [0.16, 0.56, -0.12], [0.36, 0.52, -0.05], [MOUNT.bucketBase[0] + 0.08, MOUNT.bucketBase[1] + 0.08, -0.03]]} />
                <group ref={innerDipper} userData={PIVOT}>
                  {!fixedDipper && (
                    <>
                      <mesh geometry={plate([[0.5, -0.055], [modelled - 0.03, -0.065, 0.02], [modelled, -0.05, 0.03], [modelled, 0.07, 0.04], [modelled - 0.4, 0.1, 0.1], [0.5, 0.115]], 0.16, { bevel: 0.012 })} material={mats.paint} />
                      <mesh geometry={geo.box(0.42, 0.05, 0.1, 0.012)} material={mats.paint} position={[MOUNT.bucketBase[0] + 0.06, 0.4, 0]} />
                    </>
                  )}
                  <HydraulicCylinder ref={bucketCyl} radius={0.05} barrelLength={CYL.bucket.barrelLength} rodLength={CYL.bucket.rodLength} circuit="bucket" />
                  <JointPin position={[MOUNT.bucketBase[0], MOUNT.bucketBase[1], 0]} width={0.16} radius={0.03} />
                  {/* tipping lever and link */}
                  <group ref={tipLever} userData={PIVOT} position={[modelled - TIPPING.pivotBack, TIPPING.pivotY, 0]}>
                    {[-0.125, 0.125].map((z) => (
                      <mesh key={z} geometry={plate(linkOutline(TIPPING.lever, 0.045, 0.042, 0.026), 0.024, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, z]} />
                    ))}
                    <JointPin width={0.29} radius={0.024} boss="blackGloss" />
                    <JointPin position={[TIPPING.lever, 0, 0]} width={0.28} radius={0.026} boss="blackGloss" />
                  </group>
                  <group ref={tipLink} userData={PIVOT}>
                    {[-0.075, 0.075].map((z) => (
                      <mesh key={z} geometry={plate(linkOutline(TIPPING.link, 0.045, 0.045, 0.03), 0.028, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, z]} />
                    ))}
                  </group>
                  <group ref={bucket} userData={{ ...PIVOT, piece: 'backhoe:bucket' }} position={[modelled, 0, 0]}>
                    <RearTool tool={tool} coupler={coupler} reach={dippers.standard.bucketM} />
                  </group>
                </group>
              </group>
            </group>

            {/* Chapter 3 — dig envelope in the swing plane */}
            <group userData={piece('none')}>
              <WorkingEnvelope ref={envelope} origin={env.origin} size={env.size} params={env.params} />
            </group>
          </group>
        </group>
      </RigBatch>
    </>
  );
}
