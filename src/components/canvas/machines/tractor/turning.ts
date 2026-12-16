import { figuresOf } from '../../../../data/tractors';
import type { Layout } from './tractorLayout';

/**
 * Path of the outer front wheel, from the published turning diameter: its radius, and the
 * distance of its centre from the middle of the tractor. The centre lies on the line of the
 * rear axle, and the axle of the steered wheel points at it through the king pin.
 */
export function turning(L: Layout, side: 'l' | 'r', braked = false): { radius: number; centre: number } | null {
  const t = figuresOf(L.model, L.drive).turningMm;
  const d = braked ? t.withBrakes : (t.withoutBrakes ?? t.withBrakes);
  if (!d) return null;
  const radius = d[side] / 2000;
  const pin = radius - (L.front.z - L.front.pinZ);
  return { radius, centre: Math.sqrt(pin * pin - L.wheelbase * L.wheelbase) - L.front.pinZ };
}

/** Steering angle where no circle is published. Illustrative. */
const ASSUMED_LOCK = 0.62;
/** Largest angle of the inner front wheel where only the circle with one braked wheel is published. */
const BRAKED_LOCK = 0.74;

/** At full lock: distance from the middle of the tractor to the centre of its circle. */
export const turnCentre = (L: Layout, side: 'l' | 'r'): number => turning(L, side)?.centre ?? L.wheelbase / Math.tan(ASSUMED_LOCK);

/**
 * The same distance for the steering itself. With one rear wheel braked a tractor turns in a
 * smaller circle than its front wheels are set to, so these stay at a realistic angle.
 */
export function steeredCentre(L: Layout, side: 'l' | 'r'): number {
  const centre = turnCentre(L, side);
  const { withBrakes, withoutBrakes } = figuresOf(L.model, L.drive).turningMm;
  return withBrakes && !withoutBrakes ? Math.max(centre, L.wheelbase / Math.tan(BRAKED_LOCK) + L.front.pinZ) : centre;
}
