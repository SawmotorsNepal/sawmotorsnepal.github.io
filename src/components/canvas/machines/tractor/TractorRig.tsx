import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3, type Group } from 'three';
import { figuresOf, tractorModel, type TractorSpec } from '../../../../data/tractors';
import { clamp, DEG, dampFactor, lerp, smoothstep } from '../../../../lib/tracks';
import { extra, frameDelta, joint, stage } from '../../../../lib/stage';
import { transient, useExperienceStore } from '../../../../store/useExperienceStore';
import { circuitDrive, circuitPressure, globalUniforms, setEngineBay } from '../../../../shaders/uniforms';
import { PIVOT } from '../../batch/bakeRig';
import { RigBatch } from '../../batch/RigBatch';
import { arcPoints, geo, lathe, plate, sheet, type V3 } from '../../parts/geometry';
import { setLivery, useMats } from '../../parts/MachineMaterials';
import { HydraulicCylinder, cylinderLengths, type CylinderHandle } from '../../parts/HydraulicCylinder';
import { Hose } from '../../parts/Hose';
import { JointPin } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import { AgriWheel } from '../../parts/AgriWheel';
import { discDepth } from '../../parts/tractorWheels';
import { EngineBay } from '../../engine/EngineBay';
import { ExhaustPlume } from '../../engine/ExhaustPlume';
import { groundState } from '../../Ground';
import { DOWN_PIPE, silencerOf, TractorBody } from './TractorBody';
import { hitchPhaseIndex, LINK_ANGLE, TRACTOR_TRACKS } from './tractorChoreography';
import { INPUT, MAST, Rotavator, TrailerHitch, TurningCircle, type CircleHandle } from './TractorImplements';
import { tractorLayout, type Layout } from './tractorLayout';
import { piece } from '../../explorer/piece';
import { steeredCentre, turnCentre, turning } from './turning';

/**
 * ACE tractors, VEER 3000 to ACE 100. One rig: the layout gives every model and drive its
 * published size, the cover photo its bodywork (see TractorBody).
 *
 *   tractor ← drives around its turning circle in Chapter 4
 *   ├─ body: hood, driveline, platform, fenders, canopy or cabin
 *   ├─ rear wheels, front wheels on knuckles that turn about the king pins
 *   └─ three-point linkage: lift arms, rods, lower links, top link
 *      └─ implement with its rotor ← driven by the PTO shaft
 */

/** +1 = right side, −1 = left side (x points forward, y up). */
const zs = [1, -1] as const;
const UP = new Vector3(0, 1, 0);
const turnTo = new Quaternion();
const vA = new Vector3();
const vB = new Vector3();
/** Turns of the PTO shaft per second on screen (at 540 rpm the real one makes nine). */
const PTO_TURNS = 1.1;

/** Point at distance `a` from A and `b` from B, above and behind the line from A back to B. */
function meet(ax: number, ay: number, a: number, bx: number, by: number, b: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy);
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const mx = ax + (dx * along) / d;
  const my = ay + (dy * along) / d;
  return [mx + (dy * h) / d, my - (dx * h) / d];
}

/** Positions of the linkage for a lift between 0 (implement on the ground) and 1 (raised). */
export function linkage(L: Layout) {
  const K = L.link;
  const angle = (lift: number) => lerp(LINK_ANGLE.down, LINK_ANGLE.up, lift) * DEG;
  const pin = (a: number): [number, number] => [K.x - K.length * Math.cos(a), K.y + K.length * Math.sin(a)];
  const half = (a: number): [number, number] => [K.x - K.length * 0.5 * Math.cos(a), K.y + K.length * 0.5 * Math.sin(a)];
  const mast: [number, number] = [MAST.x * L.q, MAST.y * L.q];
  const mastLength = Math.hypot(...mast);
  const ground = pin(angle(0));
  // Level on the ground; the fixed top link tips the implement back as it rises.
  const top = Math.hypot(K.topX - ground[0] - mast[0], K.topY - ground[1] - mast[1]);
  const middle = half(angle(0.5));
  const rod = Math.hypot(K.armX - K.armLength - middle[0], K.armY - middle[1]);
  return (lift: number) => {
    const a = angle(lift);
    const [px, py] = pin(a);
    const [hx, hy] = half(a);
    const [ex, ey] = meet(K.armX, K.armY, K.armLength, hx, hy, rod);
    const [tx, ty] = meet(K.topX, K.topY, top, px, py, mastLength);
    return {
      links: -a,
      pin: [px, py] as const,
      rodFoot: [hx, hy] as const,
      arm: Math.atan2(ey - K.armY, K.armX - ex),
      armEnd: [ex, ey] as const,
      rod,
      top: [tx, ty] as const,
      topLength: top,
      tilt: Math.atan2(ty - py, tx - px) - Math.atan2(mast[1], mast[0]),
    };
  };
}

export default function TractorRig({ spec }: { spec: TractorSpec }) {
  const mats = useMats();
  const modelId = useExperienceStore((s) => s.tractor);
  const drive = useExperienceStore((s) => s.drive);
  const a = useExperienceStore((s) => s.attachments);
  // While a class changes, the store may already name a model of the next one.
  const model = spec.models.find((m) => m.id === modelId) ?? tractorModel(spec.models[0].id);
  const L = useMemo(() => tractorLayout(model, drive), [model, drive]);
  const { q } = L;
  const weights = a.frontWeights ?? model.look.weights.standard;
  const rearWeights = a.rearWeights ?? /^One each/.test(model.rearWeight ?? '');
  const hitch = a.trailerHitch ?? model.trailerHitch === 'Standard';
  const powerSteering = figuresOf(model, drive).steering === 'Power';
  const pose3 = useMemo(() => linkage(L), [L]);
  /** Without a published circle the tractor stays where it is and only shows its steering. */
  const round = useMemo(() => turning(L, 'l') !== null, [L]);
  /** Centre of the circle it drives, and of the circles its front wheels are set to. */
  const centre = useMemo(() => turnCentre(L, 'l'), [L]);
  const steered = useMemo(() => ({ l: steeredCentre(L, 'l'), r: steeredCentre(L, 'r') }), [L]);
  const K = L.link;

  const tractor = useRef<Group>(null);
  const knuckles = useRef<(Group | null)[]>([]);
  const tieRod = useRef<Group>(null);
  const links = useRef<Group>(null);
  const arms = useRef<Group>(null);
  const rods = useRef<Group>(null);
  const topLink = useRef<Group>(null);
  const implement = useRef<Group>(null);
  const rotor = useRef<Group>(null);
  const shaft = useRef<Group>(null);
  const shaftSpin = useRef<Group>(null);
  const sleeve = useRef<Group>(null);
  const rams = useRef<(CylinderHandle | null)[]>([]);
  const steerRam = useRef<CylinderHandle>(null);
  const circle = useRef<CircleHandle>(null);

  const pose = useRef({ roll: 0, round: 0, steer: 0, yaw: 0, hitch: 0.55, pto: 0, turn: 0, implement: 0, first: true });
  /** Distance rolled by each wheel: rear right and left, front right and left. */
  const rolled = useRef([0, 0, 0, 0]);
  const prev = useRef({ steer: 0, hitch: 0.55 });

  // Assist rams: axle housing → middle of the lift arms.
  const ram = useMemo(() => {
    const foot: [number, number] = [L.rearX + 0.05 * q, 0.55 * q];
    const at = (lift: number): [number, number] => {
      const { armEnd } = pose3(lift);
      return [lerp(K.armX, armEnd[0], 0.62), lerp(K.armY, armEnd[1], 0.62)];
    };
    const all = Array.from({ length: 13 }, (_, i) => {
      const [x, y] = at(i / 12);
      return Math.hypot(x - foot[0], y - foot[1]);
    });
    return { foot, at, ...cylinderLengths(Math.min(...all), Math.max(...all)) };
  }, [L, q, pose3, K]);

  // Steering linkage. The arms point back on the beam axle and forward on the driven axle,
  // where the tie rod and the ram lie in front of the housing.
  const steering = useMemo(() => {
    const arm = (L.four ? 1 : -1) * 0.155 * q;
    const inset = 0.03 * q;
    const y = L.front.r + (L.four ? 0.02 : 0.045) * q;
    /** Angle of both front wheels for a share of the lock, +1 = fully left. */
    const angles = (share: number): [number, number] => {
      const side = share < 0 ? -1 : 1;
      const full = Math.atan(L.wheelbase / (side > 0 ? steered.l : steered.r));
      const c = L.wheelbase / Math.tan(Math.max(Math.abs(share), 1e-4) * full);
      return zs.map((s) => side * Math.atan(L.wheelbase / (c + side * s * L.front.pinZ))) as [number, number];
    };
    /** Ball joint at the end of a steering arm. */
    const joint = (s: 1 | -1, angle: number, out: Vector3) =>
      out.set(L.frontX + arm * Math.cos(angle) - s * inset * Math.sin(angle), y, s * L.front.pinZ - arm * Math.sin(angle) - s * inset * Math.cos(angle));
    const base: V3 = [L.frontX + arm * 0.9, y, 0.02];
    const lengths = Array.from({ length: 25 }, (_, i) => joint(1, angles(i / 12 - 1)[0], vB).distanceTo(vA.set(...base)));
    const rest = joint(1, 0, vA).distanceTo(joint(-1, 0, vB));
    return { arm, inset, y, angles, joint, base, rest, ram: cylinderLengths(Math.min(...lengths), Math.max(...lengths)) };
  }, [L, q, steered]);

  useEffect(() => {
    setLivery(model.look.livery === 'orange' ? 'aceOrange' : 'aceBlue');
    globalUniforms.uBpScanMin.value = L.rearEnd - 0.3;
    globalUniforms.uBpScanMax.value = L.frontEnd + 0.3;
    // Hood, stack and the upper part of the near front tyre, which stands before the engine.
    setEngineBay([L.hood.dash - 0.06, L.engine.position[1] - 0.16 * q, -L.hood.half - 0.14], [L.hood.nose + 0.06, L.stack.top + 0.1, L.front.z + 0.4], -1, 3);
    return () => {
      groundState.slide = 0;
    };
  }, [L, model, q]);

  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const p = pose.current;
    const pv = prev.current;
    const cf = transient.cf;
    const snap = transient.snapThisFrame || p.first;
    p.first = false;
    const k = snap ? 1 : dampFactor(5.5, dt);
    const now = (name: keyof typeof TRACTOR_TRACKS) => joint(name, TRACTOR_TRACKS[name], cf);

    p.roll += (now('roll') - p.roll) * k;
    p.round += ((round ? now('round') : 0) - p.round) * k;
    p.steer += (joint('steer', TRACTOR_TRACKS[round ? 'steer' : 'steerOnSpot'], cf) - p.steer) * k;
    p.yaw += (extra('yaw') * DEG - p.yaw) * k;
    p.hitch += (now('hitch') - p.hitch) * k;
    p.pto += (now('pto') - p.pto) * k;
    p.implement += (now('implement') - p.implement) * k;
    p.turn = snap ? 0 : p.turn + dt * p.pto * PTO_TURNS * Math.PI * 2;
    groundState.opacity = 1;
    groundState.slide = p.roll;

    // ── driving: once around a point on the line of the rear axle, to the left. Every wheel
    // rolls the length of its own path, so none of them slips.
    const turned = p.round * Math.PI * 2;
    const cos = Math.cos(turned);
    const sin = Math.sin(turned);
    if (tractor.current) {
      tractor.current.position.set(L.rearX * (1 - cos) + centre * sin, 0, L.rearX * sin - centre * (1 - cos));
      tractor.current.rotation.y = turned + p.yaw;
    }
    // On the front page it only weaves a little; the outer wheels then roll further.
    zs.forEach((s, i) => {
      rolled.current[i] = p.roll + turned * (centre + s * L.rear.z) + p.yaw * s * L.rear.z;
      rolled.current[2 + i] = p.roll + turned * (Math.hypot(L.wheelbase, centre + s * L.front.pinZ) + s * (L.front.z - L.front.pinZ)) + p.yaw * s * L.front.z;
    });

    // ── steering: the axles of both front wheels point at the centre of the circle ──
    const angles = steering.angles(p.steer);
    zs.forEach((_s, i) => {
      const g = knuckles.current[i];
      if (g) g.rotation.y = angles[i];
    });
    steering.joint(1, angles[0], vA);
    steerRam.current?.set(vB.set(...steering.base), vA);
    if (tieRod.current) {
      steering.joint(-1, angles[1], vB);
      tieRod.current.position.copy(vB);
      vA.sub(vB);
      tieRod.current.scale.y = vA.length() / steering.rest;
      tieRod.current.quaternion.copy(turnTo.setFromUnitVectors(UP, vA.normalize()));
    }

    // ── three-point linkage ──────────────────────────────────────────────
    const J = pose3(p.hitch);
    if (links.current) links.current.rotation.z = J.links;
    if (arms.current) arms.current.rotation.z = -J.arm;
    if (rods.current) {
      rods.current.position.set(J.rodFoot[0], J.rodFoot[1], 0);
      rods.current.rotation.z = Math.atan2(J.armEnd[1] - J.rodFoot[1], J.armEnd[0] - J.rodFoot[0]) - Math.PI / 2;
    }
    // Without an implement the top link hangs down.
    const coupled = smoothstep(0.45, 1, p.implement);
    if (topLink.current) topLink.current.rotation.z = lerp(1.3, Math.atan2(K.topY - J.top[1], K.topX - J.top[0]), coupled);
    zs.forEach((s, i) => {
      const [x, y] = ram.at(p.hitch);
      rams.current[i]?.set(vA.set(ram.foot[0], ram.foot[1], s * 0.27 * q), vB.set(x, y, s * 0.27 * q));
    });

    // ── implement and PTO shaft ──────────────────────────────────────────
    const shown = p.implement > 0.01;
    const back = (1 - p.implement) * -2.4;
    if (implement.current) {
      implement.current.position.set(J.pin[0] + back, J.pin[1] * p.implement + (1 - p.implement) * 0.24 * q, 0);
      implement.current.rotation.z = J.tilt * coupled;
      implement.current.scale.setScalar(shown ? smoothstep(0, 0.35, p.implement) : 1e-4);
    }
    if (rotor.current) rotor.current.rotation.z = -p.turn * 0.45;
    const ct = Math.cos(J.tilt);
    const st = Math.sin(J.tilt);
    vA.set(L.pto.x, L.pto.y, 0);
    vB.set(J.pin[0] + (INPUT.x * ct - INPUT.y * st) * q, J.pin[1] + (INPUT.x * st + INPUT.y * ct) * q, 0);
    const reach = vA.distanceTo(vB);
    if (shaft.current) {
      shaft.current.position.copy(vA);
      shaft.current.rotation.z = Math.atan2(vB.y - vA.y, vB.x - vA.x);
      shaft.current.scale.setScalar(coupled > 0.02 ? coupled : 1e-4);
    }
    if (shaftSpin.current) shaftSpin.current.rotation.x = p.turn;
    if (sleeve.current) sleeve.current.position.x = reach;

    circle.current?.set(stage.aids ? now('circle') : 0);

    // ── circuits ─────────────────────────────────────────────────────────
    const inv = snap ? 0 : 1 / Math.max(dt, 1e-3);
    const vSteer = clamp(((p.steer - pv.steer) * inv) / 1.4, -1, 1);
    const vLift = clamp(((p.hitch - pv.hitch) * inv) / 0.9, -1, 1);
    pv.steer = p.steer;
    pv.hitch = p.hitch;
    circuitDrive.lift.velocity = vLift;
    circuitDrive.lift.load = 0.1 + 0.35 * p.hitch * Math.max(coupled, 0.4);
    circuitDrive.steering.velocity = powerSteering ? vSteer : 0;
    circuitDrive.steering.load = 0.08;
    circuitDrive.supply.velocity = Math.max(Math.abs(vLift), powerSteering ? Math.abs(vSteer) : 0) * 0.9;
    circuitDrive.supply.load = 0.2;

    // ── telemetry ─────────────────────────────────────────────────────────
    const t = transient.telemetry;
    t.steerDeg = (angles[0] + angles[1]) / 2 / DEG;
    t.hitchPct = p.hitch * 100;
    t.hitchPhase = hitchPhaseIndex(cf);
    t.ptoOn = p.pto > 0.5;
    t.pressurePct = Math.max(circuitPressure('lift'), circuitPressure('steering')) * 100;
    t.flowDir = Math.abs(vLift) < 0.03 ? 0 : Math.sign(vLift);
  });

  const rollOf = [0, 1, 2, 3].map((i) => () => rolled.current[i]);
  const tyres = figuresOf(model, drive).tyres;
  const [from, to] = silencerOf(L);
  const outlet = DOWN_PIPE(L);
  const E = L.engine;
  const stackHeight = L.stack.top - 0.1 - L.stack.y0;
  const pump: V3 = [L.hood.dash + 0.34 * q, 0.78 * q, -0.19 * q];

  return (
    <>
      {!L.compact && <ExhaustPlume origin={L.light ? [L.stack.x, L.stack.top, L.stack.z + 0.16] : [L.stack.x + 0.16, L.stack.top, L.stack.z]} direction={L.light ? [0, 1, 0.7] : [0.7, 1, 0]} />}
      {L.compact && <ExhaustPlume origin={[outlet[0] - 0.05, outlet[1] - 0.03, outlet[2] - 0.05]} direction={[-0.5, -0.35, -1]} />}
      <TurningCircle ref={circle} L={L} />
      <RigBatch>
        <group ref={tractor} userData={PIVOT}>
        <TractorBody L={L} weights={weights} ropsBar={a.ropsBar} beacon={a.beacon} />
        {hitch && (
          <group userData={piece('linkage:hitch')}>
            <TrailerHitch L={L} />
          </group>
        )}
        <EngineBay
          position={E.position}
          scale={E.scale}
          facing={1}
          cylinders={model.engine.cylinders}
          turbo={model.engine.turbo}
          stack={
            L.compact
              ? { base: [outlet[0] - 0.05, outlet[1], outlet[2] - 0.03], height: 0, bend: 0, under: [[outlet[0] + 0.27, outlet[1] + 0.17, outlet[2]], [outlet[0] + 0.01, outlet[1] + 0.17, outlet[2]]] }
              : { base: [L.stack.x, L.stack.y0, L.stack.z], height: stackHeight, bend: L.light ? 'out' : 1, silencer: [from + 0.03, to - 0.03] }
          }
          airCleaner={[L.hood.nose - 0.34 * q, L.hood.noseY - 0.1 * q, 0.02]}
          ats={false}
        />

        {/* ═════════════ WHEELS AND AXLES ═════════════ */}
        {zs.map((s, i) => (
          <group key={s} userData={piece(`wheels:rear-${s > 0 ? 'right' : 'left'}`)}>
            <AgriWheel
              position={[L.rearX, L.rear.r, s * L.rear.z]}
              side={s}
              kind="rear"
              diameter={L.rear.diameterM}
              width={L.rear.widthM}
              rimRatio={L.rear.rimRatio}
              size={tyres.rear}
              large={L.large}
              weight={rearWeights}
              getRoll={rollOf[i]}
            />
          </group>
        ))}
        <group userData={piece(`${L.four ? 'front-axle-4wd' : 'front-axle'}:beam`)}>
          <FrontAxle L={L} />
        </group>
        {zs.map((s, i) => (
          <group key={s} ref={(g) => void (knuckles.current[i] = g)} userData={PIVOT} position={[L.frontX, L.front.r, s * L.front.pinZ]}>
            <group userData={piece(`wheels:front-${s > 0 ? 'right' : 'left'}`)}>
              <AgriWheel
                position={[0, 0, s * (L.front.z - L.front.pinZ)]}
                side={s}
                kind={L.four ? 'driven' : 'front'}
                diameter={L.front.diameterM}
                width={L.front.widthM}
                rimRatio={L.front.rimRatio}
                size={tyres.front}
                large={L.large}
                getRoll={rollOf[2 + i]}
              />
            </group>
            <group userData={piece(`${L.four ? 'front-axle-4wd' : 'front-axle'}:knuckle-${s > 0 ? 'right' : 'left'}`)}>
              <Knuckle L={L} side={s} arm={steering.arm} inset={steering.inset} armY={steering.y - L.front.r} />
            </group>
          </group>
        ))}
        <group ref={tieRod} userData={{ ...PIVOT, piece: 'steering:tie-rod' }}>
          <mesh geometry={geo.cylY0(0.013, steering.rest, 14)} material={mats.steel} />
          {[0, steering.rest].map((y) => (
            <mesh key={y} geometry={geo.sphere(0.024, 14)} material={mats.graphite} position={[0, y, 0]} />
          ))}
        </group>

        {/* ═════════════ REAR LINKAGE ═════════════ */}
        {zs.map((s) => (
          <group key={s} userData={piece('linkage:pins')}>
            <JointPin position={[K.x, K.y, s * K.half * 0.86]} width={0.06} radius={0.022 * q} boss="blackGloss" />
            <JointPin position={[K.armX, K.armY, s * 0.22 * q]} width={0.1 * q} radius={0.03 * q} boss="blackGloss" />
          </group>
        ))}
        <group ref={links} userData={{ ...PIVOT, piece: 'linkage:links' }} position={[K.x, K.y, 0]}>
          {zs.map((s) => (
            <group key={s}>
              <mesh geometry={plate([[0.05 * q, -0.032 * q, 0.02], [0.05 * q, 0.032 * q, 0.02], [-K.length, 0.026 * q, 0.02], [-K.length - 0.04 * q, 0, 0.02], [-K.length, -0.026 * q, 0.02]], 0.024 * q, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, s * K.half]} />
              <mesh geometry={geo.sphere(0.032 * q, 18)} material={mats.steel} position={[-K.length, 0, s * K.half]} />
              {/* check chains keep the links from swinging sideways */}
              <Strut from={[-0.02, -0.02, s * 0.14 * q]} to={[-K.length * 0.55, -0.02, s * (K.half - 0.02)]} radius={0.008} material={mats.steel} />
            </group>
          ))}
        </group>
        <group ref={arms} userData={{ ...PIVOT, piece: 'lift:arms' }} position={[K.armX, K.armY, 0]}>
          {zs.map((s) => (
            <mesh key={s} geometry={plate([[0.05 * q, -0.04 * q, 0.03], [0.05 * q, 0.04 * q, 0.03], [-K.armLength, 0.026 * q, 0.02], [-K.armLength - 0.03 * q, 0, 0.02], [-K.armLength, -0.026 * q, 0.02]], 0.032 * q, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, s * 0.27 * q]} />
          ))}
        </group>
        <group ref={rods} userData={{ ...PIVOT, piece: 'linkage:rods' }}>
          {zs.map((s) => (
            <group key={s} position={[0, 0, s * 0.285 * q]}>
              <mesh geometry={geo.cylY0(0.014 * q, pose3(0).rod, 14)} material={mats.steel} />
              <mesh geometry={geo.cylY0(0.022 * q, pose3(0).rod * 0.42, 16)} material={mats.blackGloss} position={[0, pose3(0).rod * 0.3, 0]} />
              {[0, pose3(0).rod].map((y) => (
                <mesh key={y} geometry={geo.cylZ(0.021 * q, 0.05 * q, 16)} material={mats.graphite} position={[0, y, 0]} />
              ))}
            </group>
          ))}
        </group>
        <group userData={piece('linkage:top-link')}>
          <JointPin position={[K.topX, K.topY, 0]} width={0.12 * q} radius={0.02 * q} boss="blackGloss" />
        </group>
        <group ref={topLink} userData={{ ...PIVOT, piece: 'linkage:top-link' }} position={[K.topX, K.topY, 0]}>
          <Strut from={[0, 0, 0]} to={[-pose3(0).topLength, 0, 0]} radius={0.015 * q} material={mats.steel} />
          <Strut from={[-pose3(0).topLength * 0.24, 0, 0]} to={[-pose3(0).topLength * 0.76, 0, 0]} radius={0.026 * q} material={mats.blackGloss} />
        </group>

        {/* ═════════════ IMPLEMENT AND PTO SHAFT ═════════════ */}
        <group ref={implement} userData={{ ...PIVOT, piece: 'none' }}>
          <Rotavator
            L={L}
            rotor={(blades) => (
              <group ref={rotor} userData={PIVOT}>
                {blades}
              </group>
            )}
          />
        </group>
        <group ref={shaft} userData={{ ...PIVOT, piece: 'none' }}>
          <group ref={shaftSpin} userData={PIVOT}>
            <mesh geometry={geo.box(0.5 * q, 0.036 * q, 0.022 * q, 0.004)} material={mats.steel} position={[0.25 * q, 0, 0]} />
            <mesh geometry={geo.box(0.07 * q, 0.075 * q, 0.036 * q, 0.01)} material={mats.graphite} position={[0.035 * q, 0, 0]} />
            <group ref={sleeve} userData={PIVOT}>
              <mesh geometry={geo.box(0.4 * q, 0.052 * q, 0.04 * q, 0.006)} material={mats.graphite} position={[-0.2 * q, 0, 0]} />
              <mesh geometry={geo.box(0.07 * q, 0.036 * q, 0.08 * q, 0.01)} material={mats.steel} position={[-0.035 * q, 0, 0]} />
            </group>
          </group>
        </group>

        {/* ═════════════ HYDRAULICS ═════════════ */}
        <group userData={piece('hydraulics:pump-and-pipes')}>
          <group position={pump as [number, number, number]}>
            <mesh geometry={geo.cylZ(0.052 * q, 0.13 * q, 28)} material={mats.graphite} rotation={[0, Math.PI / 2, 0]} />
            <mesh geometry={geo.box(0.022 * q, 0.14 * q, 0.1 * q, 0.012)} material={mats.graphite} position={[0.062 * q, 0, 0]} />
            <mesh geometry={geo.cylY0(0.02 * q, 0.065 * q, 18)} material={mats.steel} />
        </group>
        <Hose circuit="supply" radius={0.018 * q} points={[[L.rearX + 0.46 * q, 0.56 * q, -0.168 * q], [L.hood.dash - 0.1 * q, 0.56 * q, -0.17 * q], [L.hood.dash + 0.14 * q, 0.62 * q, -0.172 * q], [pump[0] - 0.02, pump[1] - 0.05 * q, -0.19 * q]]} />
        {zs.map((s) => (
          <Hose
            key={`lf${s}`}
            circuit="lift"
            radius={0.0135 * q}
            points={[[pump[0], pump[1] + 0.05 * q, -0.19 * q], [L.hood.dash + 0.2 * q, 0.95 * q, s < 0 ? -0.15 * q : -0.04 * q], [L.hood.dash - 0.02 * q, 0.885 * q, s * 0.125 * q], [L.rearX + 0.56 * q, 0.865 * q, s * 0.135 * q], [L.rearX + 0.38 * q, 0.9 * q, s * 0.2 * q], [L.rearX + 0.2 * q, 0.8 * q, s * 0.232 * q], [ram.foot[0] + 0.015, ram.foot[1] + 0.05 * q, s * 0.27 * q]]}
          />
        ))}
        </group>
        <group userData={piece('lift:rams')}>
          {zs.map((s, i) => (
            <HydraulicCylinder key={s} ref={(h) => void (rams.current[i] = h)} radius={0.034 * q} barrelLength={ram.barrelLength} rodLength={ram.rodLength} circuit="lift" />
          ))}
        </group>
        {powerSteering && (
          <group userData={piece('steering:cylinder')}>
            <HydraulicCylinder ref={steerRam} radius={0.026 * q} barrelLength={steering.ram.barrelLength} rodLength={steering.ram.rodLength} circuit="steering" />
            {/* from the valve under the dashboard along the right side of the engine */}
            {[0, 1].map((i) => (
              <Hose
                key={i}
                circuit="steering"
                radius={0.0105 * q}
                points={[[L.hood.dash + 0.06 * q, 1.04 * q, (0.07 + i * 0.03) * q], [L.hood.dash + 0.12 * q, 0.84 * q, 0.162 * q], [L.hood.dash + (0.2 + i * 0.03) * q, 0.58 * q, 0.166 * q], [L.frontX - 0.5 * q, (0.5 + i * 0.026) * q, 0.186 * q], [L.frontX - 0.2 * q, L.front.r + (0.1 + i * 0.026) * q, 0.17 * q], [steering.base[0] - (L.four ? 0.06 : 0.02) * q, steering.y + 0.06 * q, (0.07 + i * 0.07) * q], [steering.base[0], steering.y + 0.02 * q, (0.05 + i * 0.1) * q]]}
              />
            ))}
          </group>
        )}
        </group>
      </RigBatch>
    </>
  );
}

/** Turns with the wheel: stub or final drive between king pin and disc, and the steering arm. */
function Knuckle({ L, side: s, arm, inset, armY }: { L: Layout; side: 1 | -1; arm: number; inset: number; armY: number }) {
  const mats = useMats();
  const { q } = L;
  const out = L.front.z - L.front.pinZ;
  const disc = out + discDepth(L.front.widthM, L.four ? 'driven' : 'front');
  const r = L.front.r * L.front.rimRatio;
  return (
    <group>
      {L.four ? (
        <>
          {/* swivel housing on the king pin, final drive up to the disc */}
          <mesh geometry={geo.cylY0(0.068 * q, 0.22 * q, 28)} material={mats.graphite} position={[0, -0.11 * q, 0]} />
          {[-0.118 * q, 0.1 * q].map((y) => (
            <mesh key={y} geometry={geo.cylY0(0.046 * q, 0.018 * q, 24)} material={mats.blackGloss} position={[0, y, 0]} />
          ))}
          <mesh geometry={geo.cylZ(Math.min(0.1 * q, r * 0.46), disc, 32)} material={mats.graphite} position={[0, 0, (s * disc) / 2]} />
          <mesh geometry={geo.cylZ(Math.min(0.135 * q, r * 0.6), 0.04, 36)} material={mats.graphite} position={[0, 0, s * (disc - 0.03)]} />
        </>
      ) : (
        <>
          {/* stub axle, hub with its grease seal */}
          <mesh geometry={geo.cylZ(0.032 * q, disc, 20)} material={mats.graphite} position={[0, 0, (s * disc) / 2]} />
          <mesh geometry={geo.cylZ(r * 0.3, 0.06, 28)} material={mats.graphite} position={[0, 0, s * (disc - 0.035)]} />
          <mesh geometry={geo.cylY0(0.042 * q, 0.1 * q, 22)} material={mats.graphite} position={[0, -0.05 * q, 0]} />
        </>
      )}
      {L.model.look.station === 'cabin' && (
        <>
          {/* fixed mudguard over the tyre, carried by the knuckle */}
          <mesh geometry={sheet(arcPoints(0, 0, L.front.r + 0.075, 46, 136, 18), 0.014, L.front.widthM * 0.96, { bevel: 0.004 })} material={mats.trim} position={[0, 0, s * out]} />
          {[0.09, -0.09].map((x) => (
            <Strut key={x} from={[x * 0.5, 0.02, s * 0.0]} to={[x, L.front.r + 0.07, s * (out - L.front.widthM * 0.44)]} radius={0.012} material={mats.trim} />
          ))}
        </>
      )}
      <mesh
        geometry={plate([[0, -0.03 * q, 0.012], [arm, -0.02 * q, 0.016], [arm + Math.sign(arm) * 0.022 * q, 0, 0.016], [arm, 0.02 * q, 0.016], [0, 0.03 * q, 0.012]], 0.024 * q, { bevel: 0.005 })}
        material={mats.graphite}
        position={[0, armY - 0.02 * q, -s * inset]}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </group>
  );
}

/** Beam axle of the 2WD, or the driven axle with its propeller shaft. */
function FrontAxle({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, frontX: X } = L;
  const y = L.front.r;
  const { pinZ } = L.front;
  const under = 0.56 * q;
  if (L.four) {
    return (
      <group>
        {/* housing: thick in the middle, tapering to the yokes that hold the king pins */}
        <mesh geometry={geo.sphere(0.135 * q, 28)} material={mats.graphite} position={[X - 0.01, y, 0.06 * q]} />
        <mesh geometry={geo.cyl(0.05 * q, 0.1 * q, 0.2 * q, 24)} material={mats.graphite} position={[X - 0.14 * q, y, 0.06 * q]} rotation={[0, 0, Math.PI / 2]} />
        {zs.map((s) => (
          <group key={s}>
            <mesh geometry={lathe([[0.078 * q, 0], [0.066 * q, (pinZ - 0.07 * q) * 0.6], [0.056 * q, pinZ - 0.075 * q]], 28)} material={mats.graphite} position={[X, y, 0]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} />
            <mesh geometry={geo.box(0.085 * q, 0.3 * q, 0.05 * q, 0.018)} material={mats.graphite} position={[X, y, s * (pinZ - 0.092 * q)]} />
            {[0.132, -0.132].map((h) => (
              <mesh key={h} geometry={geo.box(0.085 * q, 0.028 * q, 0.14 * q, 0.01)} material={mats.graphite} position={[X, y + h * q, s * (pinZ - 0.03 * q)]} />
            ))}
          </group>
        ))}
        {/* pivot on the front frame, propeller shaft under the gearbox */}
        <mesh geometry={geo.box(0.26 * q, Math.max(0.05, under + 0.1 * q - y), 0.18 * q, 0.02)} material={mats.blackGloss} position={[X, (y + under + 0.1 * q) / 2, 0]} />
        <Strut from={[L.rearX + 0.5 * q, 0.48 * q, 0.06 * q]} to={[X - 0.2 * q, y, 0.06 * q]} radius={0.028 * q} material={mats.trim} />
      </group>
    );
  }
  const beam = y + 0.13 * q;
  return (
    <group>
      <mesh geometry={geo.box(0.1 * q, 0.11 * q, pinZ * 2 - 0.02, 0.015)} material={mats.blackGloss} position={[X, beam, 0]} />
      <mesh geometry={geo.box(0.2 * q, Math.max(0.05, under + 0.12 * q - beam), 0.16 * q, 0.02)} material={mats.blackGloss} position={[X, (beam + under + 0.12 * q) / 2, 0]} />
      {zs.map((s) => (
        <group key={s}>
          {/* king pin in its sleeve at the end of the beam */}
          <mesh geometry={geo.cylY0(0.04 * q, 0.13 * q, 24)} material={mats.blackGloss} position={[X, beam - 0.065 * q, s * pinZ]} />
          <mesh geometry={geo.cylY0(0.026 * q, 0.2 * q, 20)} material={mats.steel} position={[X, y + 0.04 * q, s * pinZ]} />
          {/* radius rod back to the gearbox */}
          <Strut from={[X - 0.03, beam - 0.02, s * pinZ * 0.52]} to={[X - 0.62 * q, 0.52 * q, s * 0.12 * q]} radius={0.018 * q} material={mats.blackGloss} />
        </group>
      ))}
    </group>
  );
}
