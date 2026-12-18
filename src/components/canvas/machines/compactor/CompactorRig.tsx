import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import type { CompactorSpec } from '../../../../data/machines';
import { clamp, DEG, dampFactor } from '../../../../lib/tracks';
import { driven, frameDelta, joint } from '../../../../lib/stage';
import { transient, useExperienceStore } from '../../../../store/useExperienceStore';
import { circuitDrive, circuitPressure, cutaway, globalUniforms, setEngineBay } from '../../../../shaders/uniforms';
import { PIVOT, QUIET_PIVOT } from '../../batch/bakeRig';
import { RigBatch } from '../../batch/RigBatch';
import { arcPoints, geo, plate } from '../../parts/geometry';
import { setLivery, useMats } from '../../parts/MachineMaterials';
import { HydraulicCylinder, cylinderLengths, type CylinderHandle } from '../../parts/HydraulicCylinder';
import { Hose } from '../../parts/Hose';
import { WheelSet } from '../../parts/WheelSet';
import { SoilStrip, type SoilHandle } from '../../effects/SoilStrip';
import { EngineBay } from '../../engine/EngineBay';
import { ExhaustPlume } from '../../engine/ExhaustPlume';
import { groundState } from '../../Ground';
import { compactPhaseIndex, COMPACTOR_TRACKS, vibrationAt } from './compactorChoreography';
import { Drum, DrumMotor, DrumYoke, RearModule } from './CompactorBody';
import { AIR_CLEANER, compactorLayout, ENGINE, STACK, STACK_HEIGHT } from './compactorLayout';
import { piece } from '../../explorer/piece';

/**
 * FORMA FSD 115 / FSD 124 — single-drum vibratory soil compactor, modelled on the side
 * photo and the dimension drawing of its leaflet.
 *
 *   root (pitched up by the pads when the pad foot drum stands on hard ground)
 *   ├─ rear module: frame, platform, hood, engine, driven wheels
 *   └─ front module ← rotation.y = articulation (±37°)
 *      └─ oscillation ← rotation.x (±10°) about the joint
 *         ├─ yoke: side plates, bumper, rubber mounts
 *         └─ drum ← vibrates against the mounts, rolls about Z
 *            └─ vibration shaft with off-centre weights ← spins inside the drum
 */

const zs = [1, -1] as const;
const vA = new Vector3();
const vB = new Vector3();
/** Height of the joint above ground: the drum half tips about this point. */
const JOINT_Y = 0.78;
/** Turns of the vibration shaft per second on screen (the real one makes 33 to 40). */
const SLOW_MOTION = 1.5;
/** Drum movement on screen per millimetre of amplitude (the real one would be invisible). */
const ENLARGED = 0.008;

export default function CompactorRig({ spec }: { spec: CompactorSpec }) {
  const mats = useMats();
  const modelId = useExperienceStore((s) => s.compactorModel);
  const drumType = useExperienceStore((s) => s.drum);
  const closedCab = useExperienceStore((s) => s.attachments.closedCab);
  const L = useMemo(() => compactorLayout(spec, modelId, drumType), [spec, modelId, drumType]);
  const model = spec.models[modelId];

  const stance = useRef<Group>(null);
  const front = useRef<Group>(null);
  const tilt = useRef<Group>(null);
  const shake = useRef<Group>(null);
  const drum = useRef<Group>(null);
  const shaft = useRef<Group>(null);
  const steerCyl = useRef<(CylinderHandle | null)[]>([]);
  const soil = useRef<SoilHandle>(null);

  const pose = useRef({ roll: 0, steer: 0, osc: 0, cut: 0, soil: 0, amp: 0, spin: 0, phase: 0, effort: 0, force: 0.2, first: true });
  const prev = useRef({ roll: 0, steer: 0 });

  // Steering cylinders: frame → yoke, over the full articulation.
  const STEER = useMemo(() => {
    const at = (a: number, s: number) => {
      vA.set(-0.52, 0, s * 0.36);
      vB.set(0.46 * Math.cos(a) + s * 0.34 * Math.sin(a), 0, -0.46 * Math.sin(a) + s * 0.34 * Math.cos(a));
      return vA.distanceTo(vB);
    };
    const all = Array.from({ length: 25 }, (_, i) => at((-37 + (74 * i) / 24) * DEG, 1));
    return cylinderLengths(Math.min(...all), Math.max(...all));
  }, []);

  useEffect(() => {
    setLivery('fsd');
    globalUniforms.uBpScanMin.value = L.rear - 0.3;
    globalUniforms.uBpScanMax.value = L.front + 0.3;
    return () => {
      cutaway.value = 0;
    };
  }, [L]);

  useFrame((_, dtRaw) => {
    const dt = frameDelta(dtRaw);
    const p = pose.current;
    const pv = prev.current;
    const cf = transient.cf;
    const snap = transient.snapThisFrame || p.first;
    p.first = false;
    const k = snap ? 1 : dampFactor(5.5, dt);
    const now = (name: keyof typeof COMPACTOR_TRACKS) => joint(name, COMPACTOR_TRACKS[name], cf);
    if (snap) p.phase = 0;

    p.roll += (now('roll') - p.roll) * k;
    p.steer += (now('steer') * DEG - p.steer) * k;
    p.osc += (now('oscillation') * DEG - p.osc) * k;
    p.cut += (now('drumCut') - p.cut) * k;
    p.soil += (now('soil') - p.soil) * k;
    groundState.opacity = now('groundOpacity');

    // ── vibration: the shaft runs up and down, the drum follows its weights ──
    const mode = vibrationAt(cf);
    const setting = mode === 'off' ? null : model.vibration[mode];
    const ks = snap ? 1 : dampFactor(3.2, dt);
    p.spin += ((setting ? setting.frequencyHz / 40 : 0) - p.spin) * ks;
    p.amp += ((setting ? setting.amplitudeMm : 0) - p.amp) * ks;
    p.phase += dt * p.spin * SLOW_MOTION;
    p.effort += ((mode === 'high' ? 1 : mode === 'low' ? 0.55 : cf >= 2.88 && cf < 3 ? 1 : 0.12) - p.effort) * (snap ? 1 : dampFactor(1.8, dt));
    const tonnes = setting ? setting.totalForceT : model.drums[drumType].drumModuleKg / 1000;
    p.force += (tonnes / 38 - p.force) * ks;
    const turn = p.phase * Math.PI * 2;
    const throwM = p.amp * ENLARGED;
    if (shake.current) shake.current.position.set(L.drumX + Math.cos(turn) * throwM * 0.5, L.drumR + Math.sin(turn) * throwM, 0);
    if (shaft.current) shaft.current.rotation.z = turn;

    // ── stance, articulation, oscillation ────────────────────────────────
    // Pads lift the drum off the studio floor, but sink into the soil of Chapter 3.
    const lift = L.pad * (1 - p.soil);
    if (stance.current) stance.current.rotation.z = Math.asin(lift / (2 * L.drumX));
    if (front.current) {
      front.current.rotation.y = p.steer;
      // The drum's lower edge stays on the ground while it tips, which raises its centre.
      front.current.rotation.z = Math.asin((L.drumHalf * Math.abs(Math.sin(p.osc))) / L.drumX);
    }
    if (tilt.current) tilt.current.rotation.x = p.osc;
    if (drum.current) drum.current.rotation.z = -p.roll / L.drumR - driven(L.drumR);
    const cs = Math.cos(p.steer);
    const ss = Math.sin(p.steer);
    zs.forEach((s, i) => {
      steerCyl.current[i]?.set(vA.set(-0.52, 0.78, s * 0.36), vB.set(0.46 * cs + s * 0.34 * ss, 0.78, -0.46 * ss + s * 0.34 * cs));
    });

    // ── cutaway: the hood in Chapter 2, the near side of the drum in Chapter 3 ──
    cutaway.value = p.cut;
    // The near tyre stands in front of the engine, so the first box takes its upper part too.
    if (cf < 1.995) setEngineBay([L.rear - 0.02, 0.98, -0.64], [-0.98, 2.64, 1.3], -1, 2);
    else setEngineBay([L.drumX - 0.82, -0.2, -0.42], [L.drumX + 0.82, 1.62, 1.3], -1, 2);

    // ── circuits ─────────────────────────────────────────────────────────
    const inv = snap ? 0 : 1 / Math.max(dt, 1e-3);
    const vRoll = clamp(((p.roll - pv.roll) * inv) / 2.4, -1, 1);
    const vSteer = clamp(((p.steer - pv.steer) * inv) / (60 * DEG), -1, 1);
    pv.roll = p.roll;
    pv.steer = p.steer;
    const shakeLoad = p.amp / 1.85;
    circuitDrive.travel.velocity = vRoll;
    circuitDrive.travel.load = 0.12 + 0.2 * Math.abs(vRoll);
    circuitDrive.vibration.velocity = shakeLoad * 0.9;
    circuitDrive.vibration.load = 0.05 + 0.6 * shakeLoad;
    circuitDrive.steering.velocity = vSteer;
    circuitDrive.steering.load = 0.08;
    circuitDrive.supply.velocity = Math.max(Math.abs(vRoll), shakeLoad * 0.8, Math.abs(vSteer));
    circuitDrive.supply.load = 0.25;

    soil.current?.update({ roll: p.roll, phase: p.phase, vibration: shakeLoad, force: p.force, effort: p.effort, opacity: p.soil });

    // ── telemetry ─────────────────────────────────────────────────────────
    const t = transient.telemetry;
    t.steerDeg = p.steer / DEG;
    t.oscillationDeg = p.osc / DEG;
    t.vibration = mode;
    t.compactPhase = compactPhaseIndex(cf);
    t.pressurePct = Math.max(circuitPressure('travel'), circuitPressure('vibration'), circuitPressure('steering')) * 100;
    t.flowDir = Math.abs(vRoll) < 0.03 ? 0 : Math.sign(vRoll);
  });

  const getRoll = () => pose.current.roll;
  const pump: [number, number, number] = [-0.98, 1.02, 0];

  return (
    <>
      <ExhaustPlume origin={[STACK[0] - 0.06, STACK[1] + STACK_HEIGHT + 0.05, STACK[2]]} direction={[-1, 0.55, 0]} />
      <SoilStrip ref={soil} drumX={L.drumX} drumRadius={L.drumR} halfWidth={L.drumHalf} pads={L.pad > 0} />
      <RigBatch>
        <group position={[L.rearX, 0, 0]}>
          <group ref={stance} userData={PIVOT}>
            <group position={[-L.rearX, 0, 0]}>
              {/* ═════════════ REAR MODULE ═════════════ */}
              <RearModule L={L} closedCab={closedCab} />
              <EngineBay position={ENGINE.position} scale={ENGINE.scale} facing={-1} stack={{ base: STACK, height: STACK_HEIGHT, bend: 0 }} airCleaner={AIR_CLEANER} ats />
              <group userData={piece('drive:rear-axle')}>
                <mesh geometry={geo.box(0.36, 0.34, 1.16, 0.06)} material={mats.graphite} position={[L.rearX, L.tyreR, 0]} />
                <mesh geometry={geo.sphere(0.25, 28)} material={mats.graphite} position={[L.rearX, L.tyreR, 0]} />
                {zs.map((s) => (
                  <mesh key={s} geometry={geo.cylZ(0.22, 0.2, 32)} material={mats.graphite} position={[L.rearX, L.tyreR, s * (L.tyreZ - 0.24)]} />
                ))}
              </group>
              <group userData={piece('wheels:tyres')}>
                <WheelSet
                  wheels={zs.map((s) => ({ x: L.rearX, y: L.tyreR, z: s * L.tyreZ, mirror: s < 0 }))}
                  diameter={L.tyre.diameterM}
                  width={L.tyre.widthM}
                  pattern="diamond"
                  rimRatio={0.47}
                  getRoll={getRoll}
                />
              </group>

              <group userData={piece('frames:joint')}>
                {/* joint: forked plates and the pin */}
                {[0.55, 1.01].map((y) => (
                  <mesh key={y} geometry={plate([[-0.42, -0.3], [-0.04, -0.17, 0.04], ...arcPoints(0, 0, 0.165, -80, 80, 10), [-0.04, 0.17, 0.04], [-0.42, 0.3]], 0.06, { bevel: 0.01 })} material={mats.paint} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} />
                ))}
                <mesh geometry={geo.cylY0(0.07, 0.58, 28)} material={mats.steel} position={[0, 0.49, 0]} />
              </group>

              {/* ═════════════ HYDRAULICS ═════════════ */}
              <group userData={piece('drive:pumps')}>
                {/* pumps on the engine */}
                <mesh geometry={geo.box(0.3, 0.24, 0.26, 0.04)} material={mats.graphite} position={pump} />
              </group>
              <group userData={piece('hydraulics:hoses')}>
                {/* the supply from the tank, then the three circuits */}
                <Hose circuit="supply" radius={0.026} points={[[-1.5, 1.22, 0.1], [-1.25, 1.12, 0.08], [pump[0] - 0.1, pump[1] + 0.06, 0.06]]} />
                {zs.map((s) => (
                  <Hose key={`tr${s}`} circuit="travel" radius={0.03} points={[[pump[0], pump[1] - 0.06, s * 0.08], [-1.12, 0.82, s * 0.16], [L.rearX + 0.12, L.tyreR + 0.1, s * 0.12]]} />
                ))}
                {zs.map((s) => (
                  <Hose key={`vb${s}`} circuit="vibration" radius={0.026} points={[[pump[0] + 0.12, pump[1], s * 0.05], [-0.6, 1.12, 0.16 + s * 0.04], [-0.2, 1.17, 0.12 + s * 0.03], [0, 1.16, s * 0.035]]} />
                ))}
                {L.driven && zs.map((s) => <Hose key={`td${s}`} circuit="travel" radius={0.022} points={[[pump[0] + 0.1, pump[1] - 0.04, s * 0.1], [-0.6, 1.02, -0.2 + s * 0.04], [-0.2, 1.1, -0.12 + s * 0.03], [0, 1.1, -0.05 + s * 0.03]]} />)}
                {zs.map((s) => (
                  <Hose key={`st${s}`} circuit="steering" radius={0.016} points={[[pump[0] + 0.14, pump[1] + 0.04, s * 0.1], [-0.7, 0.96, s * 0.3], [-0.5, 0.84, s * 0.36]]} />
                ))}
              </group>
              <group userData={piece('steering:cylinders')}>
                {zs.map((s, i) => (
                  <HydraulicCylinder key={s} ref={(h) => void (steerCyl.current[i] = h)} radius={0.048} barrelLength={STEER.barrelLength} rodLength={STEER.rodLength} circuit="steering" />
                ))}
              </group>

              {/* ═════════════ FRONT MODULE ═════════════ */}
              <group ref={front} userData={{ ...PIVOT, piece: 'frames:front' }}>
                <group position={[0, JOINT_Y, 0]}>
                  <group ref={tilt} userData={PIVOT}>
                    <group position={[0, -JOINT_Y, 0]}>
                      <DrumYoke L={L} />
                      {zs.map((s) => (
                        <Hose key={`vf${s}`} circuit="vibration" radius={0.026} points={[[0, 1.16, s * 0.035], [0.24, 1.12, 0.3 + s * 0.04], [0.5, 1.12, 0.8 + s * 0.03], [0.72, 1.04, 1.0 + s * 0.02], [L.drumX - 0.5, 0.92, 1.02], [L.drumX - 0.06, L.drumR + s * 0.05, 1.0]]} />
                      ))}
                      {L.driven &&
                        zs.map((s) => (
                          <Hose key={`tf${s}`} circuit="travel" radius={0.022} points={[[0, 1.1, -0.05 + s * 0.03], [0.24, 1.1, -0.34 + s * 0.04], [0.5, 1.1, -0.82 + s * 0.03], [0.74, 1.02, -1.0 + s * 0.02], [L.drumX - 0.5, 0.9, -1.02], [L.drumX - 0.08, L.drumR + s * 0.05, -1.02]]} />
                        ))}
                      {L.driven && (
                        <group userData={piece('drive:drum-motor')}>
                          <DrumMotor L={L} />
                        </group>
                      )}

                      {/* the drum hangs in its rubber mounts, so only this group shakes */}
                      <group ref={shake} userData={{ ...QUIET_PIVOT, piece: 'drum:drum' }} position={[L.drumX, L.drumR, 0]}>
                        <group ref={drum} userData={PIVOT}>
                          <Drum L={L} pads={drumType === 'pd' ? spec.pads : null} />
                        </group>
                        <group ref={shaft} userData={QUIET_PIVOT}>
                          <mesh geometry={geo.cylZ(0.055, L.drumHalf * 1.3, 28)} material={mats.engineAlloy} position={[0, 0, 0.24]} />
                          {[-0.24, 0.42].map((z) => (
                            <group key={z} position={[0, 0, z]}>
                              <mesh geometry={plate([[-0.02, -0.12, 0.03], ...arcPoints(0, 0, 0.36, -80, 80, 24), [-0.02, 0.12, 0.03]], 0.34, { bevel: 0.016 })} material={mats.engineAlloy} />
                              <mesh geometry={geo.cylZ(0.12, 0.38, 32)} material={mats.engineIron} />
                              {[-0.2, 0.2].map((a) => (
                                <mesh key={a} geometry={geo.cylZ(0.03, 0.36, 6)} material={mats.engineBlack} position={[0.25 * Math.cos(a * 3), 0.25 * Math.sin(a * 3), 0]} />
                              ))}
                            </group>
                          ))}
                          <mesh geometry={geo.cylZ(0.14, 0.08, 32)} material={mats.engineBlack} position={[0, 0, 0.78]} />
                        </group>
                      </group>
                    </group>
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>
      </RigBatch>
    </>
  );
}
