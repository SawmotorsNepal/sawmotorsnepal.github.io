import { CRANK, type CylinderCount } from '../../../lib/engineCycle';
import type { EngineGlow, EngineLine } from '../../../shaders/uniforms';
import type { V3 } from '../parts/geometry';

/**
 * Routes of everything that flows in the engine bay, in engine space: +X towards the
 * radiator, Y up from the bay floor, +Z towards the camera, metres at scale 1.
 */

export const CYLINDERS: Record<CylinderCount, readonly number[]> = { 4: [-0.5, -0.28, -0.06, 0.16], 3: [-0.45, -0.17, 0.11], 2: [-0.45, -0.17] };
/** A two is one cylinder shorter: its timing cover, pump, fan and radiator stand this much nearer. */
export const FRONT: Record<CylinderCount, number> = { 4: 0, 3: 0, 2: -0.28 };
/** Middle and length of the block. */
export const BLOCK: Record<CylinderCount, readonly [x: number, length: number]> = { 4: [-0.17, 0.9], 3: [-0.17, 0.9], 2: [-0.31, 0.62] };
export const SHAFT_Y = 0.52;
export const RADIATOR_X = 0.82;
export const CORE = { y0: 0.17, y1: 0.85, halfZ: 0.35, tubes: 9 } as const;
export const TURBO = { y: 0.72, z: 0.3, turbine: -0.62, compressor: -0.8 } as const;

export interface Pipe {
  line: EngineLine;
  radius: number;
  points: V3[];
  segments?: number;
  /** Glass pipe around the flow. */
  glass?: { part: EngineGlow; radius: number };
}

export interface EngineBayProps {
  position: V3;
  scale: number;
  /** Radiator at the front (+1, backhoe) or at the rear (−1, cranes). */
  facing: 1 | -1;
  /**
   * The machine's own exhaust stack (world space). `bend` = quarter bend on top: −1 to −X, 1 to
   * +X, 'out' = to +Z. `silencer` = an upright one, as part of the stack. `under` = a silencer below the hood
   * (inlet, outlet), from which the gas leaves downwards at `base`.
   */
  stack: { base: V3; height: number; bend: -1 | 0 | 1 | 'out'; silencer?: readonly [from: number, to: number]; under?: readonly [V3, V3] };
  /** The machine's own air cleaner (world space). */
  airCleaner: V3;
  /** After Treatment System, or a plain silencer. */
  ats: boolean;
  cylinders?: CylinderCount;
  /** Without one the cylinders breathe straight from the air cleaner. */
  turbo?: boolean;
}

/** Slalom between the cylinders, up at the flywheel end, and back through the head. */
const JACKET: V3[] = [
  [0.36, SHAFT_Y, 0],
  [0.27, 0.36, 0.11],
  [0.16, 0.36, 0.125],
  [0.05, 0.37, 0],
  [-0.06, 0.38, -0.125],
  [-0.17, 0.39, 0],
  [-0.28, 0.4, 0.125],
  [-0.39, 0.42, 0],
  [-0.5, 0.44, -0.125],
  [-0.595, 0.52, -0.02],
  [-0.595, 0.66, 0.03],
  [-0.5, 0.715, 0.12],
  [-0.39, 0.715, 0],
  [-0.28, 0.715, -0.12],
  [-0.17, 0.715, 0],
  [-0.06, 0.715, 0.12],
  [0.05, 0.715, 0],
  [0.16, 0.715, -0.11],
  [0.26, 0.72, -0.03],
  [0.34, 0.78, 0],
];

/** The same loop around three cylinders. */
const JACKET_3: V3[] = [
  [0.36, SHAFT_Y, 0],
  [0.24, 0.36, 0.1],
  [0.11, 0.36, 0.125],
  [-0.03, 0.37, 0],
  [-0.17, 0.39, -0.125],
  [-0.31, 0.4, 0],
  [-0.45, 0.43, 0.125],
  [-0.56, 0.48, 0.04],
  [-0.595, 0.56, -0.02],
  [-0.595, 0.66, 0.03],
  [-0.45, 0.715, 0.12],
  [-0.31, 0.715, 0],
  [-0.17, 0.715, -0.12],
  [-0.03, 0.715, 0],
  [0.11, 0.715, 0.11],
  [0.24, 0.72, 0.03],
  [0.34, 0.78, 0],
];

/** And around two, in front of which everything stands one cylinder nearer. */
const JACKET_2: V3[] = [
  [0.36, SHAFT_Y, 0],
  [0.24, 0.36, 0.1],
  [0.11, 0.36, 0.125],
  [-0.03, 0.38, 0],
  [-0.17, 0.41, -0.125],
  [-0.28, 0.47, -0.04],
  [-0.315, 0.56, 0.02],
  [-0.315, 0.66, 0.03],
  [-0.17, 0.715, 0.12],
  [-0.03, 0.715, 0],
  [0.11, 0.715, -0.12],
  [0.24, 0.72, -0.03],
  [0.34, 0.78, 0],
];
const JACKETS: Record<CylinderCount, V3[]> = { 4: JACKET, 3: JACKET_3, 2: JACKET_2 };

const X = RADIATOR_X;
const HZ = CORE.halfZ;

export const coolantLoop = (cylinders: CylinderCount): readonly Pipe[] =>
  LOOP(cylinders).map((p) => ({ ...p, points: p.points.map(([x, y, z]): V3 => [x + FRONT[cylinders], y, z]) }));

/** For an engine with its front end at the usual place. */
const LOOP = (cylinders: CylinderCount): readonly Pipe[] => [
  { line: 'jacket', radius: 0.027, points: JACKETS[cylinders], segments: 180 },
  // Short bypass from the thermostat straight back to the pump
  { line: 'bypass', radius: 0.02, points: [[0.39, 0.8, 0.04], [0.45, 0.76, 0.13], [0.45, 0.64, 0.15], [0.39, 0.55, 0.06]] },
  // Top hose: thermostat → radiator header, which spreads the flow across the tubes
  { line: 'supply', radius: 0.034, points: [[0.36, 0.83, 0], [0.43, 0.94, 0.05], [0.6, 0.975, 0.1], [0.75, 0.94, 0.12], [X, 0.895, 0.12]] },
  { line: 'supply', radius: 0.026, points: [[X, 0.89, 0.12], [X, 0.89, 0.24], [X, 0.89, HZ]] },
  { line: 'supply', radius: 0.026, points: [[X, 0.89, 0.12], [X, 0.89, -0.1], [X, 0.89, -HZ]] },
  // Bottom header and hose: radiator → pump
  { line: 'return', radius: 0.026, points: [[X, 0.125, -HZ], [X, 0.125, 0], [X, 0.125, 0.22]] },
  { line: 'return', radius: 0.034, points: [[X, 0.125, 0.22], [0.72, 0.12, 0.31], [0.56, 0.18, 0.36], [0.44, 0.34, 0.27], [0.36, 0.48, 0.09]] },
];

const gas = (line: 'manifold' | 'exhaust' | 'stack', points: V3[], radius: number, shell = radius * 1.45): Pipe => ({
  line,
  radius,
  points,
  glass: { part: 'exhaustPipe', radius: shell },
});
const air = (line: 'intake' | 'boost', points: V3[], radius: number): Pipe => ({
  line,
  radius,
  points,
  glass: { part: 'intakePipe', radius: radius * 1.45 },
});

/** Air, gas and power lines. They end at parts of the machine, so they are routed per rig. */
export function gasAndPower({ position: [px, py, pz], scale, facing, stack, airCleaner, cylinders = 4, turbo = true }: EngineBayProps) {
  const bores = CYLINDERS[cylinders];
  const local = ([x, y, z]: V3): V3 => [(facing * (x - px)) / scale, (y - py) / scale, (z - pz) / scale];
  const base = local(stack.base);
  const cleaner = local(airCleaner);
  const top = base[1] + stack.height / scale;
  /** Cranes: the stack stands beside the engine. Backhoe: behind it, in front of the cab. */
  const beside = base[0] > 0;
  // The can sits on the way from the turbine to the stack.
  // Tractors carry the silencer upright, as the lower part of the stack.
  const upright = stack.silencer;
  const under = stack.under;
  const can: [V3, V3] = under
    ? [local(under[0]), local(under[1])]
    : upright
    ? [local([stack.base[0], upright[0], stack.base[2]]), local([stack.base[0], upright[1], stack.base[2]])]
    : beside
      ? [[-0.42, 1.0, 0.42], [0.1, 1.0, 0.45]]
      : [[-0.74, 1.02, 0.26], [-1.16, 1.05, -0.08]];
  const mid = (a: V3, b: V3, y = (a[1] + b[1]) / 2): V3 => [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2];

  const bend = 0.1 / scale;
  const rise: V3[] = [
    [base[0], base[1] + 0.12, base[2]],
    [base[0], (base[1] + top) / 2, base[2]],
    [base[0], top, base[2]],
  ];
  const tail: V3[] = stack.bend === 'out'
    ? [
        [base[0], top + bend * 0.72, base[2] + bend * 0.3],
        [base[0], top + bend, base[2] + bend],
      ]
    : stack.bend
    ? [
        [base[0] + stack.bend * facing * bend * 0.3, top + bend * 0.72, base[2]],
        [base[0] + stack.bend * facing * bend, top + bend, base[2]],
      ]
    : [];

  const inlet: V3 = [TURBO.compressor - 0.02, TURBO.y, TURBO.z];
  const front = bores[bores.length - 1];
  /** Without a turbocharger the manifold runs straight to the stack at the front of the engine. */
  const forward = !!upright && !turbo;
  /** With the stack beside the engine, as on the light tractors, the gas meets below it. */
  const beneath = forward && can[0][0] < front;
  const s = FRONT[cylinders];
  /** Where the burnt gas leaves the engine. */
  const leaving: V3 = beneath ? [can[0][0], 0.69, 0.3] : turbo ? [TURBO.turbine, TURBO.y + 0.07, 0.32] : forward ? [can[0][0] - 0.07, 0.69, 0.3] : [TURBO.turbine + 0.03, 0.72, 0.3];
  /** Fresh air on its way to the cylinders. */
  const breathing: Pipe[] = turbo
    ? [
        // air cleaner → compressor
        air(
          'intake',
          upright || under
            ? [cleaner, [cleaner[0] * 0.4, cleaner[1] + 0.1, 0.1], [-0.36, 1.04, 0.2], [-0.8, 1.0, 0.28], [-0.98, 0.86, TURBO.z], [-0.93, 0.74, TURBO.z], inlet]
            : beside
              ? [[cleaner[0], cleaner[1] + 0.2, cleaner[2]], [-0.36, 1.1, 0.2], [-0.8, 1.02, 0.28], [-0.98, 0.86, TURBO.z], [-0.93, 0.74, TURBO.z], inlet]
              : [cleaner, [cleaner[0], 0.9, 0.29], [-1.05, 0.74, TURBO.z], inlet],
          0.03,
        ),
        // compressor → over the engine → intake side of the head
        air('boost', [[TURBO.compressor, TURBO.y + 0.07, 0.25], [-0.74, 0.95, 0.1], [-0.64, 0.93, -0.14], [-0.54, 0.76, -0.26], [-0.28, 0.7, -0.28], [front + 0.02, 0.7, -0.28]], 0.026),
      ]
    : // air cleaner → along the intake side of the head
      [air('intake', [cleaner, [cleaner[0] * 0.6, cleaner[1] + 0.02, cleaner[2] - 0.1], [0.28 + s, 0.9, -0.22], [0.14 + s, 0.72, -0.28], [-0.2 + s * 0.4, 0.7, -0.28], [bores[0] - 0.02, 0.7, -0.28]], 0.027)];
  /** Collects the gas of all cylinders, towards the place where it leaves. */
  const collector: Pipe[] = beneath
    ? [bores[0] - 0.04, front + 0.04].filter((x) => Math.abs(x - leaving[0]) > 0.08).map((x) => gas('manifold', [[x, 0.685, 0.285], [(x + leaving[0]) / 2, 0.685, 0.285], leaving], 0.03))
    : forward
      ? [gas('manifold', [[bores[0] - 0.04, 0.685, 0.285], [-0.3, 0.685, 0.285], [-0.05, 0.685, 0.285], leaving], 0.03)]
      : [gas('manifold', [[front + 0.04, 0.685, 0.285], [-0.1, 0.685, 0.285], [-0.4, 0.69, 0.285], [TURBO.turbine + 0.03, TURBO.y - 0.02, 0.29]], 0.03)];
  const pipes: Pipe[] = [
    ...breathing,
    ...bores.map((x) => air(turbo ? 'boost' : 'intake', [[x, 0.7, -0.27], [x, 0.69, -0.22], [x, 0.66, -0.15]], 0.017)),
    // cylinders → manifold → turbine
    ...bores.map((x) => gas('manifold', [[x, 0.65, 0.14], [x - 0.005, 0.675, 0.22], [x - 0.03, 0.685, 0.28]], 0.019)),
    ...collector,
    // turbine → silencer or after-treatment
    under
      ? // behind the engine to the far side, then back through the silencer
        gas('exhaust', [leaving, [-0.7, 0.7, 0.18], [-0.75, 0.62, -0.06], [-0.69, 0.44, -0.28], [can[0][0] + 0.05, can[0][1] + 0.08, can[0][2]], can[0], can[1]], 0.03, 0.04)
      : upright
      ? // along the side of the engine, then up through the silencer
        gas('exhaust', forward
          ? [leaving, [can[0][0] - (beneath ? 0 : 0.015), 0.73, 0.36], [can[0][0], 0.84, can[0][2] * 0.97], can[0], can[1]]
          : [leaving, [TURBO.turbine + 0.07, 0.91, 0.38], [-0.28, 0.95, 0.44], [can[0][0] - 0.11, 0.95, can[0][2] * 0.98], [can[0][0] - 0.01, 0.98, can[0][2]], can[0], can[1]], 0.03, 0.04)
      : gas('exhaust', [leaving, [TURBO.turbine, 0.92, beside ? 0.4 : 0.34], can[0], can[1]], 0.03, 0.04),
    // → stack. The backhoe's is a solid part outside the bay, so the gas shows as its skin.
    under
      ? gas('stack', [can[1], [can[1][0] - 0.08, can[1][1] - 0.03, can[1][2]], [base[0] + 0.01, (can[1][1] + base[1]) / 2, base[2]], base], 0.032, 0.044)
      : upright
      ? gas('stack', [can[1], mid(can[1], [base[0], top, base[2]]), [base[0], top, base[2]], ...tail], 0.036, 0.05)
      : beside
        ? gas('stack', [can[1], mid(can[1], base, 1.0), ...rise, ...tail], 0.033, 0.052)
        : { line: 'stack', radius: 0.068, points: [can[1], mid(can[1], base, 1.08), ...rise] },
    // rotation leaving the crankshaft, through the gearbox and on to the axles
    { line: 'drive', radius: 0.02, points: [[0.3 + s, CRANK.y, 0], [-0.4, CRANK.y, 0], [-1.1, CRANK.y, 0], [-1.6, CRANK.y - 0.05, 0]], segments: 90 },
  ];

  const outlet = under ? base : tail.length ? tail[tail.length - 1] : rise[rise.length - 1];
  return { pipes, can, canMid: mid(can[0], can[1]), outlet };
}
