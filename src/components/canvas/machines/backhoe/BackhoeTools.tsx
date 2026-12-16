import type { BackhoeTool, LoaderTool } from '../../../../store/useExperienceStore';
import { arcPoints, geo, plate, sheet, type Corner } from '../../parts/geometry';
import { useMats } from '../../parts/MachineMaterials';
import { along, Bolts, JointPin } from '../../parts/Details';
import { BUCKET_LUG, LOADER_LUG } from './linkage';

const zs = [1, -1] as const;

/** Flat link with an eye at both ends, from the origin along +x. */
export function linkOutline(length: number, r0: number, r1: number, waist = 0): Corner[] {
  const points: Corner[] = [...arcPoints(0, 0, r0, 90, 270, 10)];
  if (waist) points.push([length / 2, -waist, length * 0.2]);
  points.push(...arcPoints(length, 0, r1, -90, 90, 10));
  if (waist) points.push([length / 2, waist, length * 0.2]);
  return points;
}

/** Loader bucket in its own space: origin at the pin, cutting edge 0.29 m below it. */
export function LoaderBucket({ width, tool, armZ }: { width: number; tool: LoaderTool; armZ: number }) {
  const mats = useMats();
  const clam = tool === 'sixInOne';
  const back: Corner[] = [[0.12, -0.275], [0.02, -0.262], [-0.07, -0.215], [-0.13, -0.13], [-0.158, 0.0], [-0.158, 0.18], [-0.13, 0.35], [-0.07, 0.47], [0.0, 0.51]];
  const cheek: Corner[] = [[0.92, -0.29, 0.02], [0.08, -0.29, 0.1], [-0.11, -0.2, 0.12], [-0.175, 0.02, 0.1], [-0.16, 0.36, 0.12], [-0.05, 0.515, 0.05], [0.07, 0.52, 0.03], [0.34, 0.34, 0.12], [0.74, -0.05, 0.08], [0.94, -0.24, 0.03]];
  return (
    <group>
      <mesh geometry={sheet(back, 0.022, width - 0.04)} material={mats.blackGloss} />
      <mesh geometry={geo.box(0.09, 0.05, width - 0.02, 0.018)} material={mats.blackGloss} position={[0.02, 0.5, 0]} />
      {/* the clam of the 6-in-1 bucket opens about the top edge */}
      <group position={[-0.06, 0.48, 0]} rotation={[0, 0, clam ? 0.5 : 0]}>
        <group position={[0.06, -0.48, 0]}>
          <mesh geometry={plate([[0.06, -0.29], [0.9, -0.292], [0.9, -0.268], [0.06, -0.264]], width - 0.04, { bevel: 0 })} material={mats.blackGloss} />
          {zs.map((s) => (
            <mesh key={s} geometry={plate(cheek, 0.035, { bevel: 0.008 })} material={mats.blackGloss} position={[0, 0, (s * (width - 0.035)) / 2]} />
          ))}
          {/* bolt-on cutting edge with teeth */}
          <mesh geometry={plate([[0.8, -0.294], [1.0, -0.292, 0.004], [0.93, -0.262], [0.8, -0.258]], width, { bevel: 0.002 })} material={mats.steel} />
          {Array.from({ length: 11 }, (_, i) => (
            <mesh key={i} geometry={plate([[0.86, -0.3], [1.06, -0.296, 0.004], [0.98, -0.255], [0.86, -0.244]], 0.07, { bevel: 0.006 })} material={mats.graphite} position={[0, 0, width * (-0.47 + (0.94 * i) / 10)]} />
          ))}
          <Bolts axis="y" at={along([0.84, -0.25, -width * 0.44], [0.84, -0.25, width * 0.44], 12)} radius={0.014} />
        </group>
      </group>
      {clam &&
        zs.map((s) => (
          <mesh key={`cy${s}`} geometry={geo.cyl(0.035, 0.035, 0.52, 18)} material={mats.graphite} position={[0.06, 0.1, s * (width / 2 + 0.05)]} rotation={[0, 0, -0.35]} />
        ))}
      {/* stiffeners, lugs for arms and links */}
      {[-0.95, -0.3, 0, 0.3, 0.95].map((z) => (
        <mesh key={z} geometry={plate([[-0.14, -0.2], [-0.19, -0.1, 0.03], [-0.205, 0.3, 0.04], [-0.13, 0.46], [-0.1, 0.3], [-0.14, 0.0]], 0.02, { bevel: 0.003 })} material={mats.blackGloss} position={[0, 0, z]} />
      ))}
      {zs.flatMap((s) =>
        [-0.075, 0.075].map((o) => (
          <mesh
            key={`${s}${o}`}
            geometry={plate([...arcPoints(0, 0, 0.075, 150, 330, 8), [0.06, -0.2], [-0.12, -0.2], [-0.15, 0.1], [-0.15, 0.44], ...arcPoints(LOADER_LUG[0] - 0.02, LOADER_LUG[1], 0.06, 60, -60, 6), [-0.06, 0.3, 0.05]], 0.03, { bevel: 0.006 })}
            material={mats.blackGloss}
            position={[0, 0, s * armZ + o]}
          />
        )),
      )}
      {zs.map((s) => (
        <group key={`pn${s}`}>
          <JointPin position={[0, 0, s * armZ]} width={0.2} radius={0.04} boss="graphite" />
          <JointPin position={[LOADER_LUG[0], LOADER_LUG[1], s * armZ]} width={0.19} radius={0.03} boss="graphite" />
        </group>
      ))}
      {tool === 'forks' && <BucketForks width={width} />}
    </group>
  );
}

/** Pallet forks hinged on the top edge of the bucket and folded down over its lip. */
function BucketForks({ width }: { width: number }) {
  const mats = useMats();
  const [x0, y0, x1, y1] = [0.02, 0.6, 1.08, -0.18];
  const slope = Math.atan2(y1 - y0, x1 - x0);
  return (
    <group>
      <mesh geometry={geo.cylZ(0.035, width * 0.7, 20)} material={mats.steel} position={[x0, y0, 0]} />
      {zs.map((s) => (
        <group key={s} position={[0, 0, s * 0.46]}>
          <mesh geometry={geo.box(0.16, 0.14, 0.17, 0.03)} material={mats.graphite} position={[x0, y0, 0]} />
          <mesh geometry={geo.box(Math.hypot(x1 - x0, y1 - y0) + 0.05, 0.06, 0.12, 0.012)} material={mats.graphite} position={[(x0 + x1) / 2, (y0 + y1) / 2, 0]} rotation={[0, 0, slope]} />
          <mesh geometry={plate([[0, -0.03, 0.01], [1.0, -0.012, 0.006], [1.0, 0.006, 0.004], [0, 0.03, 0.02]], 0.12, { bevel: 0.004 })} material={mats.steel} position={[x1 - 0.03, y1, 0]} />
        </group>
      ))}
    </group>
  );
}

/** Excavator bucket widths (visual) per capacity. */
const TOOL_WIDTH: Record<BackhoeTool, number> = {
  standard: 0.62,
  bucket009: 0.32,
  bucket012: 0.42,
  bucket030: 0.76,
  rockBreaker: 0.3,
};
/** Space the quick coupler takes between the dipper and the bucket. */
const COUPLER = 0.15;

/** Rear tool in bucket space: origin at the bucket pin, teeth at x = `reach`. */
export function RearTool({ tool, coupler, reach }: { tool: BackhoeTool; coupler: boolean; reach: number }) {
  const mats = useMats();
  if (tool === 'rockBreaker') return <RockBreaker />;
  const width = TOOL_WIDTH[tool];
  const teeth = Math.max(3, Math.round(width / 0.145));
  const shift = coupler ? COUPLER : 0;
  // Round back, straight lip: the profile on the leaflet's side view.
  const curve = [...arcPoints(0.36, 0.2, 0.4, 152, 24, 16), [0.74, 0.22], [0.755, 0.04]] as Corner[];
  const side: Corner[] = [[-0.06, -0.06, 0.03], [0.12, -0.07, 0.05], [0.7, 0.0, 0.03], [0.77, 0.02, 0.02], [0.755, 0.22], ...arcPoints(0.36, 0.2, 0.405, 24, 152, 16), [-0.07, 0.16, 0.05]];
  return (
    <group>
      <group position={[shift, 0, 0]} scale={[(reach - shift) / 0.84, 1 - shift * 0.4, 1]}>
        <mesh geometry={sheet(curve, 0.02, width - 0.03)} material={mats.blackGloss} />
        <mesh geometry={plate([[-0.05, 0.06], [-0.01, 0.06], [0.01, 0.36], [-0.03, 0.36]], width - 0.03, { bevel: 0.004 })} material={mats.blackGloss} />
        {zs.map((s) => (
          <group key={s}>
            <mesh geometry={plate(side, 0.022, { bevel: 0.005 })} material={mats.blackGloss} position={[0, 0, (s * (width - 0.022)) / 2]} />
            <mesh geometry={plate([[0.4, -0.05, 0.01], [0.78, 0.0, 0.01], [0.765, 0.15, 0.02], [0.66, 0.08, 0.03], [0.42, 0.02, 0.02]], 0.02, { bevel: 0.004 })} material={mats.graphite} position={[0, 0, s * (width / 2 + 0.006)]} />
          </group>
        ))}
        {/* lip and teeth */}
        <mesh geometry={plate([[0.715, 0.16], [0.755, 0.16], [0.79, 0.0, 0.004], [0.76, -0.01]], width, { bevel: 0.003 })} material={mats.graphite} />
        {Array.from({ length: teeth }, (_, i) => (
          <mesh key={i} geometry={plate([[0.72, 0.11, 0.01], [0.765, 0.13, 0.01], [0.845, -0.005, 0.003], [0.765, -0.012, 0.01]], 0.06, { bevel: 0.008 })} material={mats.steel} position={[0, 0, -width / 2 + 0.035 + ((width - 0.07) * i) / (teeth - 1)]} />
        ))}
      </group>
      {coupler ? (
        <QuickCoupler />
      ) : (
        [-0.11, 0.11].map((z) => (
          <mesh key={z} geometry={plate([...arcPoints(0, 0, 0.07, 170, 320, 8), [0.16, 0.12, 0.05], [0.12, 0.42, 0.05], ...arcPoints(BUCKET_LUG[0], BUCKET_LUG[1], 0.055, 60, 190, 6), [-0.05, 0.2, 0.04]], 0.035, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, z]} />
        ))
      )}
      <JointPin width={0.3} radius={0.036} boss="blackGloss" />
      <JointPin position={[BUCKET_LUG[0], BUCKET_LUG[1], 0]} width={0.28} radius={0.03} boss="blackGloss" />
    </group>
  );
}

/** Hitch between dipper and bucket: cheek plates, lock cylinder and the two bucket pins. */
function QuickCoupler() {
  const mats = useMats();
  return (
    <group>
      {zs.map((s) => (
        <mesh key={s} geometry={plate([[-0.07, -0.07, 0.04], [0.2, -0.08, 0.05], [0.24, 0.04, 0.04], [0.2, 0.36, 0.06], [0.06, 0.45, 0.05], [-0.05, 0.42, 0.04]], 0.03, { bevel: 0.006 })} material={mats.steel} position={[0, 0, s * 0.125]} />
      ))}
      <mesh geometry={geo.box(0.14, 0.34, 0.2, 0.02)} material={mats.graphite} position={[0.09, 0.18, 0]} />
      <JointPin position={[0.16, 0.3, 0]} width={0.34} radius={0.03} boss="graphite" />
      <JointPin position={[0.16, 0.0, 0]} width={0.34} radius={0.03} boss="graphite" />
    </group>
  );
}

function RockBreaker() {
  const mats = useMats();
  return (
    <group>
      {[-0.11, 0.11].map((z) => (
        <mesh key={z} geometry={plate([[-0.07, -0.07, 0.05], [0.34, -0.06, 0.05], [0.42, 0.14, 0.05], [0.34, 0.34, 0.05], [0.05, 0.44, 0.05], [-0.05, 0.4, 0.05]], 0.035, { bevel: 0.007 })} material={mats.graphite} position={[0, 0, z]} />
      ))}
      <group position={[0.34, 0.13, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh geometry={plate([[-0.12, -0.1, 0.03], [0.12, -0.1, 0.03], [0.12, 0.1, 0.03], [-0.12, 0.1, 0.03]], 0.74, { bevel: 0.015 })} material={mats.blackGloss} position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={geo.cyl(0.07, 0.1, 0.1, 24)} material={mats.graphite} position={[0, 0.78, 0]} />
        <mesh geometry={geo.cyl(0.045, 0.045, 0.34, 20)} material={mats.steel} position={[0, 0.96, 0]} />
        <mesh geometry={geo.cyl(0.004, 0.045, 0.16, 20)} material={mats.steel} position={[0, 1.21, 0]} />
        <Bolts at={[0.112, -0.112].flatMap((z) => ([[-0.08, 0.1], [0.08, 0.1], [-0.08, 0.62], [0.08, 0.62]] as const).map(([x, y]) => [x, y, z] as const))} radius={0.016} />
      </group>
      <JointPin width={0.3} radius={0.036} boss="graphite" />
      <JointPin position={[BUCKET_LUG[0], BUCKET_LUG[1], 0]} width={0.28} radius={0.03} boss="graphite" />
    </group>
  );
}
