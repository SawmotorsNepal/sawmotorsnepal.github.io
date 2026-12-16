import type { BackhoeSpec } from '../../../../data/machines';
import { backhoeSlewOffsetM, LOADER_LINKS } from '../../../../lib/kinematics';
import type { V3 } from '../../parts/geometry';
import { TOWER } from './linkage';

/** Exhaust stack (right) and air pre-cleaner (left) in front of the cab. */
export const STACK: V3 = [0.1, 1.82, -0.27];
export const STACK_HEIGHT = 1.02;
export const AIR_CLEANER: V3 = [0.14, 1.83, 0.2];

/** Positions shared by the body and the moving parts. */
export function backhoeLayout(spec: BackhoeSpec, heavyTyres: boolean) {
  const D = spec.dimensions;
  const frontX = D.wheelbaseM / 2;
  const rearX = -D.wheelbaseM / 2;
  const slewX = rearX - backhoeSlewOffsetM(spec);
  const frontTyre = heavyTyres ? spec.optionalTyres.rig : spec.tyres[0].rig;
  const rearTyre = heavyTyres ? spec.optionalTyres.rig : spec.tyres[1].rig;
  return {
    frontX,
    rearX,
    slewX,
    frontTyre,
    rearTyre,
    Rf: frontTyre.diameterM / 2,
    // The body keeps its height: the fenders are set out for the standard tyre.
    Rr: spec.tyres[1].rig.diameterM / 2,
    rearWheelY: rearTyre.diameterM / 2,
    fenderZ: D.trackRearM / 2 + spec.tyres[1].rig.widthM / 2 + 0.05,
    /** Face of the rear frame, and the stabilizer posts at its ends. */
    frameX: slewX + 0.22,
    stabX: slewX + 0.35,
    stabZ: 0.96,
    towerPins: [
      [LOADER_LINKS.pivotX, LOADER_LINKS.pivotY],
      [LOADER_LINKS.pivotX + TOWER.rod[0], LOADER_LINKS.pivotY + TOWER.rod[1]],
      [LOADER_LINKS.pivotX + TOWER.lift[0], LOADER_LINKS.pivotY + TOWER.lift[1]],
    ] as const,
  };
}

export type Layout = ReturnType<typeof backhoeLayout>;
