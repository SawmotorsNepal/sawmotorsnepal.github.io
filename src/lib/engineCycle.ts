/**
 * Four-stroke cycle of an inline engine with two to four cylinders, in slow motion. Pure maths, shared by the 3D
 * engine, the HUD and the chapter panel, so a piston, its colour and its label always
 * agree. Lengths are in engine space (see EngineBay.tsx).
 */
export const CRANK = { y: 0.24, radius: 0.07, rod: 0.18 } as const;

export const STROKES = ['Intake', 'Compression', 'Power', 'Exhaust'] as const;
export type Stroke = 0 | 1 | 2 | 3;

export type CylinderCount = 2 | 3 | 4;

/**
 * Where in the 720° cycle each cylinder is when cylinder 1 starts: firing order 1-3-4-2, or
 * 1-3-2. The two of the DI 305 NG are shown half a turn apart, one up while the other is down.
 */
const OFFSET: Record<CylinderCount, readonly number[]> = { 4: [0, 180, 540, 360], 3: [0, 240, 480], 2: [0, 540] };

const TAU = Math.PI * 2;

/** Position 0..720° of cylinder `i` for crank angle `theta` (radians). 0 = start of intake. */
export function cycleDeg(theta: number, i: number, cylinders: CylinderCount = 4): number {
  const deg = (theta / TAU) * 360 + OFFSET[cylinders][i];
  return ((deg % 720) + 720) % 720;
}

/** Crank throw of cylinder `i` in radians, seen along the shaft. */
export const throwOf = (i: number, cylinders: CylinderCount): number => ((OFFSET[cylinders][i] % 360) / 360) * TAU;

export const strokeOf = (deg: number): Stroke => Math.min(3, Math.floor(deg / 180)) as Stroke;

/** Slider-crank: piston height and connecting-rod tilt, for a crank throw at `offset` radians. */
export function pistonAt(theta: number, offset: number): { y: number; tilt: number } {
  const a = theta + offset;
  const z = CRANK.radius * Math.sin(a);
  return {
    y: CRANK.y + CRANK.radius * Math.cos(a) + Math.sqrt(CRANK.rod * CRANK.rod - z * z),
    tilt: -Math.asin(z / CRANK.rod),
  };
}

type Rgb = [number, number, number];

/** Colour and fill of the gas in one cylinder at `deg` of its cycle. */
export function chargeAt(deg: number, out: { rgb: Rgb; fill: number }) {
  const t = (deg % 180) / 180;
  const set = (r: number, g: number, b: number, fill: number) => {
    out.rgb[0] = r;
    out.rgb[1] = g;
    out.rgb[2] = b;
    out.fill = fill;
  };
  switch (strokeOf(deg)) {
    case 0: // fresh air flows in
      return set(0.16, 0.42, 0.62, 0.35 * t);
    case 1: // squeezed: deeper and brighter
      return set(0.14 + 0.3 * t, 0.36 - 0.12 * t, 0.8, 0.35 + 0.4 * t);
    case 2: {
      // fuel burns just after the top, then the gas expands and cools
      const burn = Math.exp(-t * 3.2);
      return set(1.0, 0.16 + 0.5 * burn, 0.02 + 0.3 * burn, 0.35 + 1.5 * burn);
    }
    default: // pushed out
      return set(0.55 - 0.25 * t, 0.13, 0.05, 0.32 * (1 - t));
  }
}
