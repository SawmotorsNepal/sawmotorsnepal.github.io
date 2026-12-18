import type { BufferGeometry, Material } from 'three';
import { arcPoints, cached, geo, hoseGeometry, lathe, plate, sheet, smoothLine, surface, type Corner, type V3 } from '../../parts/geometry';
import { crownPoint, hoodLines, hoodShape, hoodShell, nosePoint, sideDistance } from './hood';
import { useMats } from '../../parts/MachineMaterials';
import { CanvasDecal, drawAceLogo, drawBadge, drawEmblem, drawHeadLamp, drawHood100, drawHood305, drawHood854, drawHoodSide, drawSmv, drawVeer } from '../../parts/CanvasDecals';
import { Beacon, CabShell, Dashboard, Levers, Mirror, OperatorSeat, SteeringColumn, Tube, WorkLamp } from '../../parts/Cabin';
import { Bolts } from '../../parts/Details';
import { Strut } from '../../parts/Strut';
import type { Layout } from './tractorLayout';
import { piece } from '../../explorer/piece';

const zs = [1, -1] as const;
type Vec = [number, number, number];

/** Silencer on the stack, also the glass can of the engine scenes. */
export const silencerOf = (L: Layout): readonly [number, number] => {
  if (L.light) return L.light.silencer;
  const from = L.hood.topY - 0.14 * L.q;
  return L.model.look.station === 'cabin' ? [from, from + 0.34] : [from, from + (L.large ? 0.56 : 0.42) * L.q];
};

/** VEER 3000: end of the down draft exhaust, behind the left front wheel. */
export const DOWN_PIPE = (L: Layout): V3 => [L.hood.dash + 0.02, 0.27, -0.205];

/** Everything that stays put on the tractor: hood, black driveline, platform, fenders, station. */
export function TractorBody({ L, weights, ropsBar, beacon }: { L: Layout; weights: boolean; ropsBar: boolean; beacon: boolean }) {
  return (
    <group>
      <group userData={piece('body:hood')}>{L.compact ? <CompactHood L={L} /> : <Hood L={L} />}</group>
        <Driveline L={L} />
        <group userData={piece(`${L.four ? 'front-axle-4wd' : 'front-axle'}:frame`)}>
          <FrontFrame L={L} weights={weights} />
      </group>
        <group userData={piece('cooling:exhaust')}>
          <Exhaust L={L} />
      </group>
        <group userData={piece('body:fenders')}>
          <Fenders L={L} />
      </group>
        <Station L={L} />
        {L.light && (
          <group userData={piece('body:extras')}>
            <LightParts L={L} />
        </group>
        )}
        {L.model.look.station === 'canopy' && (
          <group userData={piece('body:canopy')}>
            <Canopy L={L} />
        </group>
        )}
        {L.model.look.station === 'cabin' && (
          <group userData={piece('body:cabin')}>
            <Cabin L={L} beacon={beacon} />
        </group>
        )}
        {ropsBar && (
          <group userData={piece('body:rops')}>
            <RopsBar L={L} />
        </group>
        )}
      </group>
    );
  }

  /** Outline seen from above, for parts that wrap around the nose: round at the front, square behind. */
  const wrapped = (back: number, front: number, half: number, round: number): Corner[] => [
    [back, -half, 0.004],
    [front, -half, round],
    [front, half, round],
    [back, half, 0.004],
  ];
  /** Turns such an outline (x, z) into the horizontal plane; its depth becomes height. */
  const FLAT: Vec = [-Math.PI / 2, 0, 0];

  /** Strip laid over the crown of the hood from side to side, between two stations. */
  const crownBand = (L: Layout, from: number, to: number, proud: number, steps = 8) => {
    const { hood: H, q } = L;
    return cached(`crown-band:${hoodShape(L)}:${H.nose.toFixed(4)}:${H.dash.toFixed(4)}:${H.half}:${q}:${from}:${to}:${proud}`, () =>
      surface(steps, 28, (i, j) => crownPoint(L, from + (to - from) * (from === 0 ? (i / steps) ** 2.2 : i / steps), (j / 28) * Math.PI, proud)),
    );
  };

  /** Blue one-piece hood with its ribbed grille, the pearl lamp frame and the side graphics. */
  function Hood({ L }: { L: Layout }) {
    const mats = useMats();
    const { hood: H, q } = L;
    const length = H.nose - H.dash;
    /** 0 = nose, 1 = dashboard. */
    const U = (u: number) => H.nose - u * length;
    const shell = hoodShell(L);
    /** The graphics cover the same part of every hood. */
    const side = { w: length * 0.985, top: 1.52 * q, low: 0.8 * q };
    const cabin = L.model.look.station === 'cabin';
    const name = L.model.id === 'di6565' ? 'DI-6565' : L.model.short;
    const strap = L.light?.strap ?? 0.79;
    const cap = L.light?.cap ?? 0.885;
    const lines = hoodLines(L);
    /** The cap stands on the crown. */
    const capY = L.light ? lines.top(cap) * q + 0.01 : H.cowlY;
    /** Upper and lower end of the strap on the side. */
    const [over, under] = L.light ? [lines.fold(strap), lines.bottom(strap)] : [1.369, 1.069];
    const graphics = cabin ? drawHood100 : L.model.id === 'di305' ? drawHood305 : L.model.id === 'di854' ? drawHood854 : (right: boolean) => drawHoodSide(name, L.large, L.four, right);
    return (
      <group>
        <mesh geometry={shell.paint} material={mats.paint} />
        <mesh geometry={shell.lining} material={mats.trim} />
        <Face L={L} />
        {zs.map((s) => (
          <group key={`sd${s}`}>
            {/* On the right side (+z) the nose points to the right of the picture. */}
            <group position={[(H.nose + U(0.985)) / 2, (side.top + side.low) / 2, s * (H.half + 0.0015)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
              <CanvasDecal
                id={`hood-${name}-${L.large && L.four ? '4' : '2'}-${s}`}
                width={side.w}
                height={side.top - side.low}
                px={2048}
                draw={graphics(s > 0)}
              />
            </group>
            {/* rubber strap between hood and cowl */}
            <mesh geometry={geo.box(0.024, (over - under) * q, 0.009, 0.003)} material={mats.trim} position={[U(strap), ((over + under) / 2) * q, s * (H.half + 0.002)]} />
          </group>
        ))}
        <mesh geometry={crownBand(L, strap - 0.012 / length, strap + 0.012 / length, 0.004)} material={mats.trim} />
        {/* rubber edge of the cowl in front of the operator */}
        <mesh geometry={crownBand(L, 0.968, hoodLines(L).end + 0.002, 0.005)} material={mats.trim} />
        {/* filler cap on the cowl */}
        <mesh geometry={geo.cylY0(0.034, 0.034, 24)} material={mats.trim} position={[U(cap), capY - 0.018, 0]} />
        <mesh geometry={geo.cyl(0.046, 0.052, 0.02, 28)} material={mats.graphite} position={[U(cap), capY + 0.022, 0]} />
        <mesh geometry={geo.box(0.07, 0.012, 0.014, 0.004)} material={mats.trim} position={[U(cap), capY + 0.036, 0]} />
      </group>
    );
  }

  /** Nose of the hood: pearl frame with two head lamps, black grille in four panels, opening in the chin. */
  function Face({ L }: { L: Layout }) {
    const mats = useMats();
    const { hood: H, q } = L;
    const front = H.nose + 0.02 * q;
    const round = 0.052 * q;
    const half = H.half + 0.008;
    const own = L.light?.face;
    const lamps = own ? { y0: own.low, y1: own.high } : { y0: H.noseY - 0.178 * q, y1: H.noseY - 0.008 * q };
    const grille = { y0: own ? own.grille.low : H.chinY + 0.092 * q, y1: lamps.y0 - 0.004 * q };
    const depth = own?.side ?? 0.178 * q;
    const deep = own?.grille.side ?? 0.211 * q;
    /** Horizontal seams of the grille. The badge sits on the third panel from below. */
    const seams = own ? [grille.y0, ...own.grille.cuts, grille.y1] : [0, 1, 2, 3, 4].map((i) => grille.y0 + (i * (grille.y1 - grille.y0)) / 4);
    const lampW = own?.lamp.width ?? H.half * 0.66;
    const lampH = own?.lamp.height ?? (lamps.y1 - lamps.y0) * 0.74;
    /** The lamps of the DI 305 NG stand out of their frame like boxes. */
    const proud = own?.lamp.proud ? 0.022 : 0;
    const mid = (lamps.y0 + lamps.y1) / 2;
    const lampY = own?.lamp.y ?? mid;
    return (
      <group>
        <mesh geometry={plate(wrapped(H.nose - depth, front, half + 0.002, round), lamps.y1 - lamps.y0, { bevel: 0.016 * q, curve: 8 })} material={mats[own?.frame ?? 'pearl']} position={[0, mid, 0]} rotation={FLAT} />
        {own?.emblem && (
          <group position={[front + 0.001, mid, 0]}>
            <mesh geometry={geo.box(0.008, 0.112, 0.118, 0.006)} material={mats.graphite} />
            <mesh geometry={geo.cylZ(0.046, 0.014, 40)} material={mats.chrome} position={[0.004, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
            <group position={[0.0122, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <CanvasDecal id="ng-emblem" width={0.086} height={0.086} px={256} draw={drawEmblem} />
            </group>
          </group>
        )}
        {zs.map((s) => (
          <group key={s} position={[front + proud, lampY, s * (own?.lamp.z ?? H.half * 0.47)]}>
            {proud > 0 && <mesh geometry={geo.box(proud + 0.03, lampH + 0.012, lampW + 0.012, 0.008)} material={mats.pearl} position={[-(proud + 0.03) / 2 - 0.001, 0, 0]} />}
            <mesh geometry={geo.box(0.006, lampH, lampW, 0.003)} material={mats.graphite} />
            <group position={[0.0045, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <CanvasDecal id="head-lamp" width={lampW} height={lampH} px={256} draw={drawHeadLamp} />
            </group>
            <mesh geometry={geo.cylZ(0.013 * q, 0.006, 20)} material={mats.lamp} position={[0.004, -0.002, 0]} rotation={[0, Math.PI / 2, 0]} />
          </group>
        ))}
        <mesh geometry={plate(wrapped(H.nose - deep, front - 0.014 * q, half - 0.0055, round), grille.y1 - grille.y0, { bevel: 0, curve: 8 })} material={mats.trim} position={[0, (grille.y0 + grille.y1) / 2, 0]} rotation={FLAT} />
        {[0, 1, 2, 3].map((i) => {
          const y = (seams[i] + seams[i + 1]) / 2;
          const pitch = seams[i + 1] - seams[i];
          /** Ribs at an even distance over the height of the panel. */
          const ribs = own ? Math.max(1, Math.floor(pitch / (0.0088 * q)) - 2) : 5;
          // The middle panels stand a little further out.
          const out = i === 1 || i === 2 ? 0.006 * q : 0.002 * q;
          return (
            <group key={i} position={[0, y, 0]}>
              <mesh geometry={plate(wrapped(H.nose - deep - 0.001 * q, front - 0.004 + out, half - 0.004, round), pitch - 0.007 * q, { bevel: 0.008 * q, curve: 8 })} material={mats.trim} rotation={FLAT} />
              {Array.from({ length: ribs }, (_, k) => (
                <mesh key={k} geometry={plate(wrapped(H.nose - deep + 0.001 * q, front - 0.0018 + out, half - 0.0018, round), 0.0042 * q, { bevel: 0, curve: 8 })} material={mats.trim} position={[0, (k - (ribs - 1) / 2) * 0.0088 * q, 0]} rotation={FLAT} />
              ))}
            </group>
          );
        })}
        <group position={[front + 0.009 * q, (seams[2] + seams[3]) / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={geo.box(0.205 * q, 0.098 * q, 0.006, 0.003)} material={mats.trim} />
          <group position={[0, 0, 0.0042]}>
            <CanvasDecal id={`badge-${L.model.look.station === 'cabin' ? 'orange' : 'silver'}`} width={0.2 * q} height={0.093 * q} px={512} draw={drawBadge(L.model.look.station === 'cabin' ? 'orange' : 'silver')} />
          </group>
      </group>
      {/* opening in the chin, held by two bolts */}
      {!own && <mesh geometry={plate([[-0.062 * q, -0.018 * q, 0.016 * q], [0.062 * q, -0.018 * q, 0.016 * q], [0.062 * q, 0.018 * q, 0.016 * q], [-0.062 * q, 0.018 * q, 0.016 * q]], 0.012, { bevel: 0.004 })} material={mats.trim} position={[H.nose + 0.001, H.chinY + 0.046 * q, 0]} rotation={[0, Math.PI / 2, 0]} />}
      {!own && <Bolts at={zs.map((s): V3 => [H.nose + 0.007, H.chinY + 0.046 * q, s * 0.042 * q])} axis="x" radius={0.006} />}
    </group>
  );
}

/** Where the black face of the VEER ends on the side, as a station, from the chin (0) to the fold (1). */
const FACE_EDGE = smoothLine([[0, 0.165], [0.25, 0.265], [0.5, 0.38], [0.75, 0.52], [1, 0.69]]);

/** VEER 3000: orange hood whose black face wraps far around the sides, projector lamps in a light line. */
function CompactHood({ L }: { L: Layout }) {
  const mats = useMats();
  const { hood: H, q } = L;
  const length = H.nose - H.dash;
  const U = (u: number) => H.nose - u * length;
  const shell = hoodShell(L);
  const { fold } = hoodLines(L);
  const key = `${H.nose.toFixed(4)}:${H.dash.toFixed(4)}`;
  const base = 0.905 * q;
  /** Black face: from the edge on the left side around the nose to the edge on the right side. */
  const face = cached(`veer-face:${key}`, () =>
    surface(14, 56, (i, j) => {
      const t = i / 14;
      const edge = sideDistance(L, FACE_EDGE(t));
      const s = j / 28 - 1;
      // Points crowd towards the rounded corner.
      const p = Math.sign(s) * Math.abs(s) ** 1.35 * edge;
      const u = Math.max(0, (Math.abs(p) - sideDistance(L, 0)) / length);
      return nosePoint(L, p, base + (fold(u) * q + 0.006 - base) * t, 0.004).at;
    }),
  );
  /** Strip between the face and the bonnet, above the lamps. */
  const brow = cached(`veer-brow:${key}`, () =>
    surface(2, 28, (i, j) => {
      const [, y, z] = crownPoint(L, 0, (j / 28) * Math.PI, 0.004);
      const low = fold(0) * q - 0.012;
      return [H.nose + 0.0045, low + ((y - low) * i) / 2, z];
    }),
  );
  /** Light line of one lamp: from high on the side down to the corner and up again on the front. */
  const line = ([[0.5, 1.232], [0.492, 1.168], [0.455, 1.118], [0.34, 1.092], [0.235, 1.068], [0.192, 1.082], [0.172, 1.122], [0.128, 1.142], [0.108, 1.2]] as const);
  const low = smoothLine([...line].reverse().map(([p, y]) => [p, y]));
  return (
    <group>
      <mesh geometry={shell.paint} material={mats.paint} />
      <mesh geometry={shell.lining} material={mats.trim} />
      <mesh geometry={crownBand(L, 0, 0.69, 0.004, 20)} material={mats.blackGloss} />
      <mesh geometry={face} material={mats.trim} />
      <mesh geometry={brow} material={mats.blackGloss} />
      {zs.map((s) => {
        const at = (p: number, y: number, proud: number) => nosePoint(L, s * p, y * q, proud);
        const lens = cached(`veer-lens:${key}:${s}`, () =>
          surface(16, 4, (i, j) => {
            const p = 0.112 + ((0.496 - 0.112) * i) / 16;
            const y = low(p);
            return at(p, y + (1.228 - y) * ((s > 0 ? 4 - j : j) / 4), 0.0065).at;
          }),
        );
        const projector = at(0.225, 1.15, 0.004);
        const yaw = Math.atan2(-projector.normal[2], projector.normal[0]) + Math.PI / 2;
        return (
          <group key={s}>
            <mesh geometry={lens} material={mats.blackGloss} />
            <Rail points={line.map(([p, y]) => at(p, y, 0.009).at)} radius={0.0065} material={mats.lamp} />
            <group position={projector.at as Vec} rotation={[0, yaw, 0]}>
              <mesh geometry={geo.cylZ(0.037, 0.026, 32)} material={mats.graphite} />
              <mesh geometry={geo.cylZ(0.031, 0.032, 32)} material={mats.chrome} />
              <mesh geometry={geo.cylZ(0.0265, 0.034, 32)} material={mats.trim} />
              <mesh geometry={geo.sphere(0.0235, 24)} material={mats.lamp} position={[0, 0, 0.006]} />
            </group>
            {/* daytime light behind the face, set into the orange side */}
            <group position={[U(0.49), 1.11 * q, s * (H.half + 0.001)]} rotation={[0, 0, 0.06]}>
              <mesh geometry={geo.box(0.032, 0.145 * q, 0.008, 0.004)} material={mats.trim} />
              <mesh geometry={geo.box(0.016, 0.125 * q, 0.011, 0.004)} material={mats.pearl} />
            </group>
            <group position={[U(0.655), 1.115 * q, s * (H.half + 0.0025)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
              <CanvasDecal id="badge-silver" width={0.155 * q} height={0.072 * q} px={512} draw={drawBadge('silver')} />
            </group>
            <group position={[U(0.775), 1.31 * q, s * (H.half + 0.002)]} rotation={[0, s > 0 ? 0 : Math.PI, s * -0.09]}>
              <CanvasDecal id="veer" width={0.27 * q} height={0.066 * q} px={768} draw={drawVeer} />
            </group>
            <mesh geometry={plate([[-0.034, -0.009, 0.004], [0.034, -0.009, 0.004], [0.034, 0.009, 0.004], [-0.034, 0.009, 0.004]], 0.006, { bevel: 0.002 })} material={mats.trim} position={[H.nose + 0.0005, 0.85 * q, s * 0.085]} rotation={[0, Math.PI / 2, 0]} />
          </group>
        );
      })}
      {/* oval badge in the middle of the face */}
      <group position={[H.nose + 0.006, 1.125 * q, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={plate(arcPoints(0, 0, 1, 0, 348, 29).map(([x, y]): Corner => [x * 0.072, y * 0.036]), 0.01, { bevel: 0.003 })} material={mats.chrome} />
        <mesh geometry={plate(arcPoints(0, 0, 1, 0, 348, 29).map(([x, y]): Corner => [x * 0.063, y * 0.029]), 0.013, { bevel: 0.002 })} material={mats.trim} />
        <group position={[0, 0, 0.0072]}>
          <CanvasDecal id="ace-chrome" width={0.094} height={0.041} px={512} draw={drawAceLogo('#e9edef')} />
        </group>
      </group>
    </group>
  );
}

/** Black castings under the hood and the seat: engine, gearbox, rear axle. They carry the tractor. */
function Driveline({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, hood: H, rearX } = L;
  const R = L.rear.r;
  const long = (L.large ? 0.72 : L.model.engine.cylinders === 2 ? 0.44 : 0.58) * q;
  const ex = H.nose - 0.3 * q - long / 2;
  const back = ex - long / 2;
  const reach = L.rear.z - L.rear.widthM * 0.34;
  /** Top of the casing where the clutch housing meets the gearbox: on its sloping upper edge. */
  const clutchTop = 0.98 * q + ((0.86 * q - 0.98 * q) * (back - 0.14 * q - H.dash)) / (back - 0.14 * q - (H.dash - 0.06 * q));
  return (
    <group>
      <group userData={piece('engine:block')}>
        {/* cylinder block, sump, timing cover */}
        <mesh geometry={geo.box(long, H.bellyY - 0.5 * q, 0.34 * q, 0.03)} material={mats.graphite} position={[ex, (H.bellyY + 0.5 * q) / 2 + 0.03, 0]} />
        <mesh geometry={geo.box(long * 0.92, 0.15 * q, 0.26 * q, 0.04)} material={mats.blackGloss} position={[ex, 0.46 * q, 0]} />
        <mesh geometry={geo.box(0.05, 0.4 * q, 0.36 * q, 0.02)} material={mats.graphite} position={[ex + long / 2 + 0.02, 0.76 * q, 0]} />
        {/* left side: injection pump, filters, pipes */}
        <mesh geometry={geo.box(0.24 * q, 0.12 * q, 0.1 * q, 0.025)} material={mats.steel} position={[ex + 0.06 * q, 0.84 * q, -0.22 * q]} />
        {Array.from({ length: L.model.engine.cylinders }, (_, i) => {
          const x = ex + 0.14 * q - i * 0.055 * q;
          return <Tube key={i} points={[[x, 0.9 * q, -0.23 * q], [x - 0.02, 1.0 * q, -0.22 * q], [ex + long * (0.36 - (i * 0.72) / (L.model.engine.cylinders - 1)), 1.04 * q, -0.175 * q]]} radius={0.0045} />;
        })}
        {[0, 0.1].map((dx) => (
          <group key={dx} position={[back + 0.07 * q + dx * q, 0.74 * q, -0.214 * q]}>
            <mesh geometry={geo.cylY0(0.037 * q, 0.14 * q, 20)} material={mats.trim} />
            <mesh geometry={geo.cylY0(0.03 * q, 0.05 * q, 20)} material={mats.reflector} position={[0, -0.05 * q, 0]} />
            <mesh geometry={geo.cylY0(0.043 * q, 0.022 * q, 20)} material={mats.steel} position={[0, 0.14 * q, 0]} />
          </group>
        ))}
      </group>
      <group userData={piece('electrical:starter')}>
        {/* right side: starter and alternator */}
        <mesh geometry={geo.cylZ(0.052 * q, 0.22 * q, 24)} material={mats.graphite} position={[back + 0.03 * q, 0.66 * q, 0.2 * q]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.055 * q, 0.12 * q, 24)} material={mats.graphite} position={[ex - long * 0.04, 0.83 * q, 0.205 * q]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.036 * q, 0.02 * q, 24)} material={mats.blackGloss} position={[ex - long * 0.04 + 0.07 * q, 0.83 * q, 0.205 * q]} rotation={[0, Math.PI / 2, 0]} />
      </group>
      <group userData={piece('engine:block')}>
        {zs.map((s) => (
          <Bolts key={s} at={[0.2, 0.5, 0.8].flatMap((t): V3[] => [[back + long * t, 0.56 * q, s * 0.172 * q]])} radius={0.012} />
        ))}
      </group>

      <group userData={piece('clutch:housing')}>
        {/* clutch housing, bolted to the engine; the release shaft boss on each side */}
        <mesh
          geometry={plate([[back + 0.02, 0.45 * q, 0.03], [back + 0.02, 1.0 * q, 0.03], [back - 0.14 * q, 0.98 * q, 0.05], [H.dash, clutchTop], [H.dash, 0.45 * q]], 0.3 * q, { bevel: 0.03 })}
          material={mats.graphite}
        />
        {zs.map((s) => (
          <Bolts key={`gb${s}`} at={Array.from({ length: 6 }, (_, i): V3 => [back - 0.02, (0.5 + i * 0.092) * q, s * 0.156 * q])} radius={0.012} />
        ))}
        {zs.map((s) => (
          <group key={`cs${s}`} position={[0, 0, s * 0.152 * q]}>
            {[0.1, 0.22, 0.34].map((d) => (
              <mesh key={d} geometry={geo.box(0.018, 0.34 * q, 0.03, 0.006)} material={mats.graphite} position={[H.dash + d * q, 0.68 * q, 0]} />
            ))}
            <mesh geometry={geo.cylZ(0.085 * q, 0.03, 28)} material={mats.graphite} position={[H.dash + 0.2 * q, 0.64 * q, 0]} />
          </group>
        ))}
      </group>
      <group userData={piece('gearbox:housing')}>
        {/* gearbox, from the clutch housing back to the rear axle */}
        <mesh
          geometry={plate([[H.dash, clutchTop], [H.dash - 0.06 * q, 0.86 * q, 0.06], [rearX + 0.4 * q, 0.84 * q], [rearX + 0.4 * q, 0.48 * q], [H.dash, 0.45 * q]], 0.3 * q, { bevel: 0.03 })}
          material={mats.graphite}
        />
        {zs.map((s) => (
          <group key={`gs${s}`} position={[0, 0, s * 0.152 * q]}>
            <mesh geometry={geo.box(0.26 * q, 0.2 * q, 0.02, 0.012)} material={mats.blackGloss} position={[(H.dash + rearX + 0.4 * q) / 2 + 0.06 * q, 0.66 * q, 0]} />
            <Bolts at={[-1, 1].flatMap((i) => [-1, 1].map((j): V3 => [(H.dash + rearX + 0.4 * q) / 2 + 0.06 * q + i * 0.11 * q, 0.66 * q + j * 0.08 * q, s * 0.012]))} radius={0.01} />
          </group>
        ))}
      </group>
      <group userData={piece('rear-axle:housing')}>
        {/* rear axle housing with the lift cover on top, and the two axle trumpets */}
        <mesh
          geometry={plate([[rearX + 0.42 * q, 0.44 * q, 0.04], [rearX + 0.42 * q, 0.9 * q, 0.05], [rearX - 0.16 * q, 1.0 * q, 0.06], [rearX - 0.3 * q, 0.9 * q, 0.05], [rearX - 0.32 * q, 0.46 * q, 0.05], [rearX - 0.1 * q, 0.38 * q, 0.05]], 0.42 * q, { bevel: 0.03 })}
          material={mats.graphite}
        />
        {zs.map((s) => (
          <group key={`ax${s}`}>
            <group userData={piece(`brakes:${s > 0 ? 'right' : 'left'}`)}>
              <mesh geometry={geo.cylZ(0.15 * q, 0.16 * q, 32)} material={mats.graphite} position={[rearX, R, s * 0.27 * q]} />
          </group>
            <mesh geometry={geo.cylZ(0.1 * q, reach - 0.2 * q, 28)} material={mats.graphite} position={[rearX, R, s * (0.2 * q + (reach - 0.2 * q) / 2)]} />
            <mesh geometry={geo.cylZ(0.155 * q, 0.07, 32)} material={mats.graphite} position={[rearX, R, s * reach]} />
            {/* drawbar supports */}
            <mesh geometry={geo.box(0.16 * q, 0.22 * q, 0.03, 0.01)} material={mats.blackGloss} position={[rearX - 0.28 * q, 0.42 * q, s * 0.12 * q]} />
          </group>
        ))}
      </group>
      <group userData={piece('rear-axle:pto')}>
        {/* PTO stub with its guard */}
        <mesh geometry={geo.cylZ(0.07 * q, 0.035 * q, 28)} material={mats.graphite} position={[L.pto.x + 0.035 * q, L.pto.y, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.019 * q, 0.1 * q, 12)} material={mats.steel} position={[L.pto.x - 0.015 * q, L.pto.y, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={sheet([[-0.1 * q, -0.07 * q], ...arcPoints(0, 0, 0.1 * q, 180, 0, 14), [0.1 * q, -0.07 * q]], -0.008, 0.13 * q)} material={mats.blackGloss} position={[L.pto.x - 0.005 * q, L.pto.y, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>
      <group userData={piece('linkage:bracket')}>
        <mesh geometry={plate([[L.link.topX - 0.02 * q, L.link.topY - 0.045 * q, 0.02], [L.link.topX - 0.035 * q, L.link.topY + 0.03 * q, 0.025], [L.link.topX + 0.03 * q, L.link.topY + 0.035 * q, 0.02], [rearX - 0.12 * q, 1.01 * q, 0.02], [rearX - 0.12 * q, 0.92 * q, 0.01], [rearX - 0.29 * q, 0.84 * q, 0.02]], 0.09 * q, { bevel: 0.008 })} material={mats.graphite} />
      </group>
    </group>
  );
}

/** Black front frame with the weight carrier and the hanging weights. */
function FrontFrame({ L, weights }: { L: Layout; weights: boolean }) {
  const mats = useMats();
  const { q, hood: H } = L;
  const { count } = L.model.look.weights;
  const carrier = !/^No/.test(L.model.drives[L.drive]?.frontWeight ?? 'No');
  const x = H.nose;
  const size = Math.min(0.3 * q, L.ballast - 0.05);
  const at = L.compact ? x + 0.04 : x + L.ballast - size - 0.02;
  const slab = (count > 6 ? 0.056 : 0.062) * q;
  const y = 0.6 * q;
  /** Suitcase weight: hooked over the carrier, with a handle in its upper edge. */
  const weight: Corner[] = [[0, -0.15 * q, 0.03], [size, -0.15 * q, 0.05], [size, 0.15 * q, 0.04], [size * 0.18, 0.17 * q, 0.03], [0, 0.12 * q, 0.02], [0, 0.03 * q, 0.01], [size * 0.28, 0.03 * q, 0.01], [size * 0.28, -0.03 * q, 0.01], [0, -0.03 * q, 0.01]];
  if (L.light) return <LightFront L={L} />;
  const grip: Corner[] = [[size * 0.36, 0.075 * q, 0.015], [size * 0.86, 0.075 * q, 0.015], [size * 0.86, 0.115 * q, 0.015], [size * 0.36, 0.115 * q, 0.015]];
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={plate([[x - 0.72 * q, 0.56 * q, 0.03], [x - 0.05 * q, 0.58 * q, 0.03], [x + 0.03 * q, 0.62 * q, 0.03], [x + 0.03 * q, 0.77 * q, 0.02], [x - 0.6 * q, 0.77 * q, 0.04], [x - 0.72 * q, 0.7 * q, 0.03]], 0.035, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, s * 0.19 * q]} />
          <Bolts at={([[0.1, 0.67], [0.22, 0.67], [0.5, 0.67], [0.62, 0.64]] as const).map(([d, h]): V3 => [x - d * q, h * q, s * 0.212 * q])} radius={0.013} />
        </group>
      ))}
      <mesh geometry={geo.box(0.06 * q, 0.16 * q, 0.42 * q, 0.015)} material={mats.blackGloss} position={[x + 0.02 * q, 0.68 * q, 0]} />
      {carrier ? (
        <>
          {/* carrier beam between the frame and the weights */}
          <mesh geometry={geo.box(at - x + size * 0.14, 0.12 * q, 0.26 * q, 0.015)} material={mats.blackGloss} position={[(x + at) / 2 + size * 0.07, y, 0]} />
          <mesh geometry={geo.box(size * 0.22, 0.052 * q, Math.max(0.3 * q, count * slab + 0.05), 0.008)} material={mats.blackGloss} position={[at + size * 0.13, y, 0]} />
          {weights &&
            Array.from({ length: count }, (_, i) => (
              <mesh key={i} geometry={plate(weight, slab * 0.93, { bevel: 0.007, holes: [grip] })} material={mats.blackGloss} position={[at, y, (i - (count - 1) / 2) * slab]} />
            ))}
        </>
      ) : (
        /* no carrier on this version: just the tow hook */
        <mesh geometry={plate([[x, 0.6 * q, 0.02], [x + 0.17 * q, 0.6 * q, 0.06], [x + 0.17 * q, 0.7 * q, 0.06], [x, 0.7 * q, 0.02]], 0.05, { bevel: 0.01, holes: [[[x + 0.08 * q, 0.63 * q, 0.015], [x + 0.14 * q, 0.63 * q, 0.015], [x + 0.14 * q, 0.67 * q, 0.015], [x + 0.08 * q, 0.67 * q, 0.015]]] })} material={mats.blackGloss} />
      )}
    </group>
  );
}

/** DI 305 NG: a deep plate around the nose. DI 854 NG: two arms that carry a wide bumper beam. */
function LightFront({ L }: { L: Layout }) {
  const mats = useMats();
  const { hood: H, rearX: X } = L;
  const x = H.nose;
  const rails = (
    <>
      {zs.map((s) => (
        <mesh key={s} geometry={plate([[x - 0.72, 0.58, 0.03], [x - 0.26, 0.6, 0.03], [x - 0.02, 0.62, 0.02], [x - 0.02, 0.74, 0.01], [x - 0.3, 0.74, 0.04], [x - 0.36, 0.785, 0.03], [x - 0.66, 0.785, 0.04], [x - 0.72, 0.72, 0.03]], 0.035, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, s * 0.22]} />
      ))}
      <mesh geometry={geo.box(0.3, 0.1, 0.4, 0.015)} material={mats.blackGloss} position={[x - 0.2, 0.665, 0]} />
    </>
  );
  if (L.light!.front === 'plate') {
    const half = H.half + 0.004;
    return (
      <group>
        {rails}
        <mesh geometry={plate(wrapped(x - 0.285, x + 0.022, half, 0.05), 0.142, { bevel: 0.006, curve: 8 })} material={mats.blackGloss} position={[0, 0.664, 0]} rotation={FLAT} />
        {zs.map((s) => (
          <Bolts key={s} at={([[0.155, 0.7], [0.26, 0.695], [0.155, 0.622], [0.26, 0.62]] as const).map(([d, y]): V3 => [x - d, y, s * (half + 0.004)])} radius={0.013} />
        ))}
        {/* pin for a tow rope under the plate */}
        <mesh geometry={geo.cylZ(0.036, 0.05, 24)} material={mats.blackGloss} position={[x - 0.02, 0.578, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.016, 0.07, 18)} material={mats.graphite} position={[x - 0.015, 0.578, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>
    );
  }
  const beam = L.frontEnd - 0.02;
  return (
    <group>
      {rails}
      {zs.map((s) => (
        <group key={s}>
          <mesh
            geometry={plate([[X + 1.9, 0.69, 0.03], [X + 2.2, 0.655, 0.06], [X + 2.36, 0.59, 0.05], [X + 2.56, 0.598, 0.05], [X + 2.68, 0.66, 0.05], [beam - 0.01, 0.73, 0.01], [beam - 0.01, 0.886, 0.005], [beam - 0.11, 0.88, 0.03], [x + 0.06, 0.785, 0.05], [x - 0.42, 0.755, 0.05], [X + 1.9, 0.79, 0.03]], 0.022, { bevel: 0.004 })}
            material={mats.blackGloss}
            position={[0, 0, s * 0.245]}
          />
          <Bolts at={([[2.26, 0.712], [2.36, 0.715], [2.26, 0.632], [2.36, 0.632]] as const).map(([d, y]): V3 => [X + d, y, s * 0.259])} radius={0.014} />
        </group>
      ))}
      <mesh geometry={geo.box(0.014, 0.165, 0.78, 0.004)} material={mats.blackGloss} position={[beam + 0.012, 0.81, 0]} />
      {/* the sheet is folded back along its upper and lower edge */}
      {[0.732, 0.888].map((y) => (
        <mesh key={y} geometry={geo.box(0.05, 0.01, 0.78, 0.003)} material={mats.blackGloss} position={[beam - 0.008, y, 0]} />
      ))}
      <mesh geometry={plate([[x + 0.02, 0.6, 0.02], [x + 0.16, 0.6, 0.05], [x + 0.16, 0.68, 0.05], [x + 0.02, 0.68, 0.02]], 0.05, { bevel: 0.01, holes: [[[x + 0.08, 0.622, 0.015], [x + 0.135, 0.622, 0.015], [x + 0.135, 0.658, 0.015], [x + 0.08, 0.658, 0.015]]] })} material={mats.blackGloss} />
    </group>
  );
}

/** Black sheets under the cowl, and on the DI 305 NG the battery box and a work lamp, both on the right. */
function LightParts({ L }: { L: Layout }) {
  const mats = useMats();
  const { hood: H, rearX: X, rear: W, fenderY: top } = L;
  const inner = W.z - W.widthM / 2 - 0.035;
  return (
    <group>
      {zs.map((s) => (
        <mesh key={s} geometry={plate([[H.dash + 0.06, 1.075, 0.01], [H.dash + 0.1, 0.985, 0.02], [H.dash + 0.44, 0.972, 0.02], [H.dash + 0.44, 1.075, 0.01]], 0.01, { bevel: 0.002 })} material={mats.trim} position={[0, 0, s * (H.half - 0.016)]} />
      ))}
      {L.model.id === 'di305' && (
        <>
          <group position={[X + 1.32, 0.66, 0.4]}>
            <mesh geometry={geo.box(0.34, 0.25, 0.2, 0.012)} material={mats.blackGloss} />
            {[-1, 1].flatMap((i) => [-1, 1].map((j) => <mesh key={`${i}${j}`} geometry={geo.box(0.085, 0.012, 0.008, 0.003)} material={mats.graphite} position={[i * 0.068, j * 0.075, 0.101]} />))}
            <mesh geometry={geo.box(0.078, 0.052, 0.002, 0)} material={mats.reflector} position={[-0.09, 0.01, 0.1012]} />
            <mesh geometry={geo.box(0.05, 0.046, 0.002, 0)} material={mats.pearl} position={[0.072, 0.012, 0.1012]} />
          </group>
          <group position={[X - 0.3, top + 0.06, inner + W.widthM * 0.62]}>
            <mesh geometry={geo.cylY0(0.011, 0.06, 14)} material={mats.trim} position={[0, -0.075, 0]} />
            <mesh geometry={lathe([[0.016, -0.06], [0.04, -0.045], [0.055, -0.014], [0.057, 0.02], [0.051, 0.026]], 32)} material={mats.trim} rotation={[0, -Math.PI / 2, 0]} />
            <mesh geometry={geo.cylZ(0.049, 0.012, 32)} material={mats.lamp} position={[-0.021, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
          </group>
        </>
      )}
    </group>
  );
}

/** Upright silencer and stack on the right side of the hood. The VEER blows down under the hood. */
function Exhaust({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, stack: S } = L;
  if (L.compact) {
    const [x, y, z] = DOWN_PIPE(L);
    return (
      <group>
        <mesh geometry={geo.cylZ(0.048, 0.26, 24)} material={mats.graphite} position={[x + 0.14, y + 0.17, z]} rotation={[0, Math.PI / 2, 0]} />
        <Rail points={[[x + 0.02, y + 0.17, z], [x - 0.03, y + 0.15, z], [x - 0.045, y + 0.08, z - 0.01], [x - 0.05, y, z - 0.03]]} radius={0.017} material={mats.graphite} />
      </group>
    );
  }
  const [from, to] = silencerOf(L);
  const cabin = L.model.look.station === 'cabin';
  const r = cabin ? 0.04 : L.light ? 0.066 : L.large && L.model.look.station === 'canopy' ? 0.082 : 0.056;
  const end = S.top - 0.1;
  return (
    <group>
      <group position={[S.x, 0, S.z]}>
        <mesh geometry={geo.sphere(0.052 * q, 18)} material={mats.graphite} position={[0, S.y0, 0]} />
        <mesh geometry={geo.cylY0(0.036, from - S.y0 + 0.02, 22)} material={mats.graphite} position={[0, S.y0, 0]} />
        <mesh geometry={geo.cylY0(r, to - from, 32)} material={mats.graphite} position={[0, from, 0]} />
        {[from, to].map((y) => (
          <mesh key={y} geometry={geo.cyl(r * (y === to ? 0.7 : 1.04), r * (y === to ? 1.04 : 0.7), 0.04, 32)} material={mats.trim} position={[0, y, 0]} />
        ))}
        <mesh geometry={geo.cylY0(0.033, end - to, 22)} material={mats.graphite} position={[0, to, 0]} />
        {/* outlet, bent forwards; on the light NG tractors outwards, away from the seat */}
        <group rotation={[0, L.light ? -Math.PI / 2 : 0, 0]}>
          <mesh geometry={geo.torus(0.09, 0.033, Math.PI * 0.42)} material={mats.graphite} position={[0.09, end, 0]} rotation={[0, Math.PI, 0]} />
        </group>
        {cabin &&
          Array.from({ length: 9 }, (_, i) => <mesh key={i} geometry={geo.torus(0.05, 0.004)} material={mats.trim} position={[0, to + 0.04 + (i * (end - to - 0.08)) / 8, 0]} rotation={[Math.PI / 2, 0, 0]} />)}
      </group>
      <Strut from={[S.x, S.y0, S.z]} to={[S.x + 0.04, S.y0 - 0.02, 0.14 * q]} radius={0.036} material={mats.graphite} />
    </group>
  );
}

/**
 * One-piece round mudguard: an arch with soft shoulders over the tyre, from angle `from` to
 * `to` (degrees, 0 = forward). Its inner edge stands at z = 0, the tyre lies towards +z.
 */
function mudguard(r: number, width: number, from: number, to: number, side: 1 | -1): { outside: BufferGeometry; inside: BufferGeometry } {
  // Across the tyre: distance from the arch radius, and from the inner edge
  const across = [[-0.1, 0], [-0.045, 0], [-0.022, 0.006], [-0.006, 0.022], [0, 0.045], [0.005, width * 0.3], [0.006, width * 0.6], [0.001, width - 0.05], [-0.008, width - 0.022], [-0.026, width - 0.005], [-0.048, width]] as const;
  const n = across.length - 1;
  const steps = 34;
  const at = (i: number, j: number, under: number): V3 => {
    const [up, z] = across[j];
    const t = i / steps;
    // The ends are rolled in a little, which hides the edge of the sheet.
    const roll = Math.max(0, Math.abs(t - 0.5) * 2 - 0.965) / 0.035;
    const a = ((from + (to - from) * t) * Math.PI) / 180;
    const rho = r + up - under - 0.012 * roll * roll;
    return [Math.cos(a) * rho, Math.sin(a) * rho, side * (z + (under ? (j < 3 ? under : j > n - 3 ? -under : 0) : 0))];
  };
  const key = `${r.toFixed(4)}:${width.toFixed(4)}:${from}:${to}:${side}`;
  return {
    outside: cached(`guard-out:${key}`, () => surface(steps, n, (i, j) => at(i, side > 0 ? j : n - j, 0))),
    inside: cached(`guard-in:${key}`, () => surface(steps, n, (i, j) => at(i, side > 0 ? n - j : j, 0.008))),
  };
}

/** Rear mudguards with lamps. */
function Fenders({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, rear: W, fenderY: top } = L;
  // The flat mudguards of the two light NG tractors reach a little further forward.
  const X = L.rearX + (L.light ? 0.08 : 0);
  const inner = W.z - W.widthM / 2 - 0.035;
  const R = W.r + (L.compact ? 0.05 : 0.07);
  const round = L.model.look.fender === 'round';
  const cabin = L.model.look.station === 'cabin';
  const low = L.floorY - 0.02;
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          {round ? (
            <>
              <mesh
                geometry={plate([[X + R * 0.86, low, 0.03], ...arcPoints(X, W.r, R, 18, 128, 18), [X - 0.1 * q, W.r + 0.28 * q, 0.1], [X + 0.3 * q, low, 0.03]], 0.022, { bevel: 0.005 })}
                material={mats.paint}
                position={[0, 0, s * inner]}
              />
              {L.compact || cabin ? (
                <OnePiece s={s} r={R} width={W.widthM * 1.1 + 0.035} from={cabin ? 4 : 14} to={cabin ? 152 : 142} at={[X, W.r, s * (inner - 0.012)]} />
              ) : (
                <>
                  {/* painted crown over the inner half of the tyre, black rubber flare outside */}
                  <mesh geometry={sheet(arcPoints(X, W.r, R, 16, 132, 22), 0.02, W.widthM * 0.62)} material={mats.paint} position={[0, 0, s * (inner + W.widthM * 0.31)]} />
                  <mesh geometry={sheet(arcPoints(X, W.r, R - 0.012, 20, 146, 24), 0.016, W.widthM * 0.46)} material={mats.trim} position={[0, 0, s * (inner + W.widthM * 0.8)]} />
                </>
              )}
              {L.compact ? (
                <>
                  {/* black tray beside the seat, grab loop behind it */}
                  <mesh geometry={sheet(arcPoints(X, W.r, R + 0.012, 34, 88, 14), -0.055, 0.115, { bevel: 0.012 })} material={mats.trim} position={[0, 0, s * (inner + 0.01)]} />
                  <mesh geometry={sheet(arcPoints(X, W.r, R + 0.07, 42, 66, 8), -0.004, 0.07)} material={mats.blackGloss} position={[0, 0, s * (inner + 0.01)]} />
                  <Rail radius={0.011} points={[[X + R * 0.02, W.r + R * 0.99, s * (inner + 0.02)], [X + R * 0.0, W.r + R + 0.085, s * (inner + 0.02)], [X - R * 0.3, W.r + R + 0.065, s * (inner + 0.02)], [X - R * 0.42, W.r + R * 0.9, s * (inner + 0.02)]]} />
                </>
              ) : (
                !cabin && (
                  <Rail radius={0.0085} points={[[X + R * Math.cos(0.72), W.r + R * Math.sin(0.72), s * (inner + 0.07)], [X + (R + 0.045) * Math.cos(0.74), W.r + (R + 0.045) * Math.sin(0.74), s * (inner + 0.07)], [X + (R + 0.045) * Math.cos(0.52), W.r + (R + 0.045) * Math.sin(0.52), s * (inner + 0.07)], [X + R * Math.cos(0.5), W.r + R * Math.sin(0.5), s * (inner + 0.07)]]} />
                )
              )}
              <FenderLamp at={[X + R * Math.cos(1.0), W.r + R * Math.sin(1.0) + 0.02, s * (inner + W.widthM * (L.compact ? 0.72 : 0.5))]} side={s} />
            </>
          ) : (
            <>
              <mesh
                geometry={plate([[X + 0.6 * q, low, 0.02], [X + 0.66 * q, top - 0.3 * q, 0.05], [X + 0.5 * q, top, 0.05], [X - 0.5 * q, top - 0.02, 0.05], [X - 0.68 * q, top - 0.2 * q, 0.04], [X - 0.64 * q, top - 0.3 * q, 0.04], [X - 0.2 * q, top - 0.34 * q, 0.1], [X + 0.2 * q, low + 0.12 * q, 0.1], [X + 0.3 * q, low, 0.02]], 0.02, { bevel: 0.005 })}
                material={mats.paint}
                position={[0, 0, s * inner]}
              />
              <mesh
                geometry={sheet([[X + 0.665 * q, top - 0.3 * q], [X + 0.61 * q, top - 0.14 * q], [X + 0.53 * q, top - 0.02], [X + 0.45 * q, top], [X - 0.46 * q, top - 0.012], [X - 0.58 * q, top - 0.07 * q], [X - 0.69 * q, top - 0.2 * q]], 0.02, W.widthM + 0.06)}
                material={mats.paint}
                position={[0, 0, s * (inner + W.widthM / 2 + 0.02)]}
              />
              {/* folded lip along the outer edge */}
              <mesh geometry={geo.box(0.98 * q, 0.035, 0.014, 0.004)} material={mats.paint} position={[X - 0.01, top - 0.016, s * (inner + W.widthM + 0.044)]} />
              {L.light ? (
                <>
                  {/* lamp on the slope in front, grab rail over the inner half of the fender */}
                  <FenderLamp at={[X + 0.62, top - 0.085, s * (inner + W.widthM * 0.62)]} side={s} />
                  <Rail radius={0.014} points={([[0.08, 0.016], [0.4, 0.016], [0.515, 0.04], [0.54, 0.12], [0.49, 0.19], [0.36, 0.235], [0.05, 0.265], [-0.5, 0.275], [-0.5, 0.245], [-0.28, 0.19], [-0.2, 0.15], [-0.2, 0.05], [-0.27, 0.016], [-0.5, 0.016]] as const).map(([x, y]): V3 => [X + x, top + y - (x < -0.4 && y < 0.02 ? 0.012 : 0), s * (inner + 0.07)])} />
                  {[0.14, 0.34, -0.34].map((x) => (
                    <mesh key={x} geometry={geo.box(0.04, 0.03, 0.044, 0.006)} material={mats.trim} position={[X + x, top + 0.012, s * (inner + 0.07)]} />
                  ))}
                </>
              ) : (
                <FenderLamp at={[X + 0.47 * q, top + 0.03, s * (inner + W.widthM * 0.62)]} side={s} />
              )}
            </>
          )}
          <mesh geometry={geo.box(0.022, 0.06, 0.1, 0.006)} material={mats.tailLight} position={[round ? X - R * 0.7 : X - 0.645 * q, round ? W.r + R * 0.75 : top - 0.115 * q, s * (inner + W.widthM * 0.5)]} rotation={[0, 0, round ? 0.8 : 0.9]} />
        </group>
      ))}
    </group>
  );
}

function OnePiece({ s, r, width, from, to, at }: { s: 1 | -1; r: number; width: number; from: number; to: number; at: V3 }) {
  const mats = useMats();
  const guard = mudguard(r, width, from, to, s);
  return (
    <group position={at as Vec}>
      <mesh geometry={guard.outside} material={mats.paint} />
      <mesh geometry={guard.inside} material={mats.trim} />
    </group>
  );
}

/** Amber and white lamp on the front edge of the mudguard. */
function FenderLamp({ at, side }: { at: V3; side: 1 | -1 }) {
  const mats = useMats();
  return (
    <group position={at as Vec}>
      <mesh geometry={geo.box(0.07, 0.07, 0.19, 0.012)} material={mats.trim} />
      <mesh geometry={geo.box(0.016, 0.054, 0.085, 0.005)} material={mats.reflector} position={[0.034, 0, side * 0.044]} />
      <mesh geometry={geo.box(0.016, 0.054, 0.075, 0.005)} material={mats.lamp} position={[0.034, 0, side * -0.044]} />
    </group>
  );
}

/** Platform, steps, seat, steering wheel, levers and dashboard. */
function Station({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, hood: H, rearX: X, floorY: Y, rear: W } = L;
  const cabin = L.model.look.station === 'cabin';
  const inner = W.z - W.widthM / 2 - 0.04;
  const from = X + 0.56 * q;
  const to = H.dash + 0.16 * q;
  const seatX = X + (L.compact ? 0.16 : 0.2) * q;
  const seatY = (L.compact ? 0.98 : 1.09) * q;
  const wheelX = H.dash + 0.03 * q;
  /** Bracket of the mirror. */
  const foot = L.light ? X + L.light.mirror[0] : H.dash + 0.16 * q;
  return (
    <group userData={piece('body:platform')}>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(to - from, 0.022, inner - 0.14 * q, 0.005)} material={mats.checker} position={[(from + to) / 2, Y, s * (inner + 0.14 * q) / 2]} />
          <mesh geometry={geo.box(to - from, 0.07 * q, 0.025, 0.006)} material={mats.blackGloss} position={[(from + to) / 2, Y - 0.03 * q, s * inner]} />
          {/* pedals */}
          <group userData={piece('controls:pedals')}>
            <Strut from={[H.dash + 0.1 * q, Y + 0.22 * q, s * 0.2 * q]} to={[H.dash - 0.0 * q, Y + 0.12 * q, s * 0.24 * q]} radius={0.011} material={mats.trim} />
            <mesh geometry={geo.box(0.02, 0.07 * q, 0.08 * q, 0.006)} material={mats.graphite} position={[H.dash - 0.01 * q, Y + 0.115 * q, s * 0.24 * q]} rotation={[0, 0, 0.5]} />
          </group>
          <Steps L={L} side={s} x={(from + to) / 2 + 0.02} z={inner} />
        </group>
      ))}
      {/* battery and tool boxes under the platform */}
      {L.large && (
        <group userData={piece('electrical:battery')}>
          <mesh geometry={geo.box(0.36 * q, 0.2 * q, 0.2 * q, 0.02)} material={mats.blackGloss} position={[to - 0.14 * q, Y - 0.13 * q, inner - 0.13 * q]} />
          <mesh geometry={geo.box(0.3 * q, 0.22 * q, 0.2 * q, 0.02)} material={mats.blackGloss} position={[to - 0.12 * q, Y - 0.14 * q, -(inner - 0.13 * q)]} />
        </group>
      )}
      {/* seat on the lift housing, with the emblem on its back */}
      <group userData={piece('body:seat')}>
        <mesh geometry={geo.box(0.26 * q, 0.12 * q, 0.28 * q, 0.02)} material={mats.graphite} position={[seatX, seatY - 0.05 * q, 0]} />
        {cabin ? <OperatorSeat position={[seatX, seatY, 0]} height={0.2 * q} /> : <PanSeat position={[seatX, seatY, 0]} q={q} tall={L.model.look.station === 'canopy' || L.compact} />}
      </group>
      {L.model.seat?.includes('SMV') && (
        <group position={[seatX - (0.175 + 0.04) * q, seatY + 0.15 * q, 0]} rotation={[0, 0, 0.2]}>
          <group position={[-0.002, 0.2 * q, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <CanvasDecal id="smv" width={0.19 * q} height={0.17 * q} px={256} draw={drawSmv} />
          </group>
        </group>
      )}
      {/* steering wheel rising from the cowl */}
      <group userData={piece('steering:wheel')}>
        <SteeringColumn position={L.light ? [X + L.light.column[0], L.light.column[1], 0] : [wheelX + 0.02, H.cowlY - 0.12 * q, 0]} length={0.25 * q} tilt={0.58} radius={0.195} />
      </group>
      <group userData={piece('controls:dashboard')}>
        <Dashboard position={[H.dash + 0.02 * q, H.cowlY - 0.1 * q, 0]} width={H.half * 1.5} face="ace" />
        {/* gear levers between the knees, lift levers beside the seat */}
        <Levers at={[[H.dash - 0.3 * q, 0.86 * q, 0.05], [H.dash - 0.36 * q, 0.86 * q, -0.06]]} height={0.3 * q} lean={0.16} />
      </group>
      <group userData={piece('lift:levers')}>
        <Levers at={[[seatX + 0.06, seatY - 0.02, 0.33 * q], [seatX + 0.13, seatY - 0.02, 0.33 * q]]} height={0.24 * q} lean={-0.2} />
      </group>
      {L.compact && zs.map((s) => <MirrorArm key={`m${s}`} L={L} side={s} />)}
      {L.compact && <SideSill L={L} z={inner} />}
      {!cabin && !L.compact && (
        <>
          {/* mirror on a bracket on the right side of the cowl */}
          <mesh geometry={geo.box(0.034, 0.06, 0.014, 0.004)} material={mats.trim} position={[foot, 1.315 * q, H.half + 0.006]} />
          <Bolts at={[-1, 1].map((i): V3 => [foot, 1.315 * q + i * 0.018, H.half + 0.013])} radius={0.006} />
          {L.light ? (
            <>
              <Rail radius={0.008} points={[[foot, 1.33, H.half + 0.016], [foot - 0.005, 1.36, H.half + 0.04], [foot - 0.06, L.light.mirror[1] - 0.02, H.half + 0.13], [foot - 0.07, L.light.mirror[1] + 0.03, H.half + 0.15]]} />
              <Mirror position={[foot - 0.095, L.light.mirror[1], H.half + 0.16]} height={0.17} width={0.11} yaw={0.2} />
            </>
          ) : (
            <>
              <Rail radius={0.009} points={[[H.dash + 0.16 * q, 1.33 * q, H.half + 0.016], [H.dash + 0.15 * q, 1.37 * q, H.half + 0.05 * q], [H.dash + 0.05 * q, H.cowlY + 0.1 * q, H.half + 0.12 * q], [H.dash - 0.02 * q, H.cowlY + 0.23 * q, H.half + 0.16 * q]]} />
              <Mirror position={[H.dash - 0.02 * q, H.cowlY + 0.32 * q, H.half + 0.17 * q]} height={0.22 * q} width={0.15 * q} yaw={0.2} />
            </>
          )}
        </>
      )}
    </group>
  );
}

/** Sprung black seat, moulded in one piece: rounded cushion and back with side bolsters and ribs. */
function PanSeat({ position, q, tall }: { position: V3; q: number; tall: boolean }) {
  const mats = useMats();
  const back = (tall ? 0.46 : 0.37) * q;
  const w = 0.225 * q;
  // Seen from above and from behind; both are pressed out of soft-edged plates.
  const cushion: Corner[] = [[-0.2 * q, -w * 0.92, 0.06 * q], [0.1 * q, -w, 0.07 * q], [0.235 * q, -w * 0.78, 0.09 * q], [0.235 * q, w * 0.78, 0.09 * q], [0.1 * q, w, 0.07 * q], [-0.2 * q, w * 0.92, 0.06 * q]];
  const rest: Corner[] = [[-w * 0.92, 0, 0.05 * q], [w * 0.92, 0, 0.05 * q], [w * 1.0, back * 0.5, 0.1 * q], [w * 0.8, back, 0.1 * q], [-w * 0.8, back, 0.1 * q], [-w * 1.0, back * 0.5, 0.1 * q]];
  return (
    <group position={position as Vec}>
      {/* suspension */}
      <mesh geometry={geo.box(0.2 * q, 0.035 * q, 0.22 * q, 0.01)} material={mats.graphite} position={[0, 0.018 * q, 0]} />
      {[0.035, 0.06, 0.085].map((y) => (
        <mesh key={y} geometry={geo.box((0.21 - y * 0.3) * q, 0.017 * q, (0.23 - y * 0.3) * q, 0.008)} material={mats.trim} position={[0, (y + 0.008) * q, 0]} />
      ))}
      <mesh geometry={plate(cushion, 0.075 * q, { bevel: 0.03 * q, curve: 8 })} material={mats.trim} position={[0, 0.145 * q, 0]} rotation={FLAT} />
      {zs.map((s) => (
        <mesh key={s} geometry={plate([[-0.17 * q, 0, 0.03 * q], [0.15 * q, 0, 0.05 * q], [0.13 * q, 0.04 * q, 0.04 * q], [-0.17 * q, 0.06 * q, 0.03 * q]], 0.062 * q, { bevel: 0.022 * q })} material={mats.trim} position={[0, 0.165 * q, s * w * 0.8]} />
      ))}
      <group position={[-0.175 * q, 0.15 * q, 0]} rotation={[0, 0, 0.2]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={plate(rest, 0.075 * q, { bevel: 0.03 * q, curve: 8 })} material={mats.trim} />
          {/* ribs on the front of the back rest */}
          {[-2, -1, 0, 1, 2].map((i) => (
            <mesh key={i} geometry={geo.box(0.014 * q, back * (0.52 - Math.abs(i) * 0.06), 0.012 * q, 0.005)} material={mats.graphite} position={[i * 0.058 * q, back * 0.52, 0.0375 * q]} />
          ))}
          {zs.map((s) => (
            <mesh key={s} geometry={plate([[-0.026 * q, 0.02 * q, 0.02 * q], [0.026 * q, 0.02 * q, 0.02 * q], [0.018 * q, back * 0.78, 0.018 * q], [-0.018 * q, back * 0.78, 0.018 * q]], 0.055 * q, { bevel: 0.02 * q })} material={mats.trim} position={[s * w * 0.84, 0, 0.03 * q]} />
          ))}
        </group>
      </group>
    </group>
  );
}

/** Two treads in a black frame below the platform; large tractors also get a grab rail. */
function Steps({ L, side: s, x, z }: { L: Layout; side: 1 | -1; x: number; z: number }) {
  const mats = useMats();
  const { q, floorY: Y } = L;
  const treads = L.large ? [0.18, 0.36] : [0.24];
  if (L.compact) return null;
  return (
    <group>
      {zs.map((e) => (
        <Strut key={e} from={[x + e * 0.13 * q, Y, s * z]} to={[x + e * 0.12 * q, Y - (L.large ? 0.4 : 0.28) * q, s * (z + 0.04)]} radius={0.014} material={mats.blackGloss} />
      ))}
      {treads.map((d) => (
        <mesh key={d} geometry={geo.box(0.26 * q, 0.02, 0.13, 0.005)} material={mats.checker} position={[x, Y - d * q, s * (z + 0.03)]} />
      ))}
      {L.large && L.model.look.station === 'canopy' && <HandRail L={L} side={s} z={z} />}
    </group>
  );
}

/** VEER 3000: mirror on two bent tubes, with the front indicator hanging at their foot. */
function MirrorArm({ L, side: s }: { L: Layout; side: 1 | -1 }) {
  const mats = useMats();
  const { q, hood: H } = L;
  const z = H.half + 0.075;
  const foot: V3 = [H.dash + 0.11, 1.03 * q, s * (H.half + 0.005)];
  return (
    <group>
      {[0, 0.045].map((d) => (
        <Rail key={d} radius={0.0075} points={[foot, [H.dash + 0.1, 1.0 * q, s * z], [H.dash + 0.065 + d * 0.6, 1.2 * q, s * (z + 0.03)], [H.dash + 0.05 + d, 1.52 * q, s * (z + 0.05)], [H.dash + 0.03, 1.63 * q, s * (z + 0.055)], [H.dash + 0.015, 1.64 * q, s * (z + 0.06)]]} />
      ))}
      <Mirror position={[H.dash - 0.015, 1.66 * q, s * (z + 0.065)]} height={0.2} width={0.125} yaw={s * 0.2} />
      <group position={[H.dash + 0.115, 0.95 * q, s * z]}>
        <mesh geometry={plate([[-0.026, -0.07, 0.026], [0.026, -0.07, 0.026], [0.026, 0.07, 0.026], [-0.026, 0.07, 0.026]], 0.03, { bevel: 0.008 })} material={mats.trim} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={plate([[-0.019, -0.006, 0.01], [0.019, -0.006, 0.01], [0.019, 0.056, 0.018], [-0.019, 0.056, 0.018]], 0.012, { bevel: 0.003 })} material={mats.reflector} position={[0.013, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
        <mesh geometry={plate([[-0.019, -0.058, 0.018], [0.019, -0.058, 0.018], [0.019, -0.01, 0.01], [-0.019, -0.01, 0.01]], 0.012, { bevel: 0.003 })} material={mats.pearl} position={[0.013, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>
    </group>
  );
}

/** VEER 3000: orange sill that runs from the mudguard along the platform and up to the hood. */
function SideSill({ L, z }: { L: Layout; z: number }) {
  const mats = useMats();
  const { q, hood: H, rearX: X, floorY: Y, rear: W } = L;
  const from = X + (W.r + 0.05) * 0.9;
  const line: Corner[] = [[from, Y + 0.16], [from + 0.02, Y + 0.05], [from + 0.07, Y + 0.004], [H.dash + 0.03, Y + 0.004], [H.dash + 0.09, Y + 0.05], [H.dash + 0.12, Y + 0.14], [H.dash + 0.135, 0.985 * q]];
  return (
    <>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={sheet(line, 0.024, 0.075, { bevel: 0.006 })} material={mats.paint} position={[0, 0, s * (z - 0.01)]} />
          <mesh geometry={geo.box(H.dash - from - 0.06, 0.012, 0.06, 0.004)} material={mats.trim} position={[(H.dash + from) / 2 + 0.04, Y + 0.012, s * (z - 0.01)]} />
        </group>
      ))}
    </>
  );
}

/** Bent tube through the given points, round at every corner. */
function Rail({ points, radius = 0.014, material }: { points: readonly V3[]; radius?: number; material?: Material }) {
  const mats = useMats();
  const geometry = cached(`rail:${radius}:${JSON.stringify(points)}`, () => hoseGeometry(points, radius, 14 * points.length, 10));
  return <mesh geometry={geometry} material={material ?? mats.trim} />;
}

/** Grab rail beside the steps: a tall hoop, and a bolted plate frame in front of it. */
function HandRail({ L, side: s, z }: { L: Layout; side: 1 | -1; z: number }) {
  const mats = useMats();
  const { q, floorY: Y, hood: H } = L;
  const at = (dx: number, y: number): V3 => [H.dash + dx * q, y, s * (z - 0.02)];
  const top = H.cowlY - 0.05 * q;
  const hoop = (a: number, b: number, high: number): V3[] => {
    const r = (a - b) / 2;
    const m = (a + b) / 2;
    return [at(a, Y), at(a, high - r * q * 0.9), at(m + r * 0.72, high - r * q * 0.28), at(m, high), at(m - r * 0.72, high - r * q * 0.28), at(b, high - r * q * 0.9), at(b, Y)];
  };
  return (
    <group>
      <Rail points={hoop(0.1, -0.1, top)} radius={0.015} />
      <Rail points={hoop(0.17, 0.0, top - 0.2 * q)} radius={0.011} />
      <Bolts at={[0.08, 0.26, 0.42].flatMap((d): V3[] => [at(0.17, Y + d * q), at(0.0, Y + d * q)]).map(([x, y, w]): V3 => [x, y, w + s * 0.011])} radius={0.0065} />
      <mesh geometry={geo.box(0.22 * q, 0.03, 0.05, 0.006)} material={mats.blackGloss} position={at(0.085, Y + 0.012)} />
    </group>
  );
}

/** Blue sun roof: one moulded shell, crowned and ribbed, with its edge turned down all around. */
function roofShell(x0: number, x1: number, half: number, top: number): { outside: BufferGeometry; inside: BufferGeometry } {
  const cx = (x0 + x1) / 2;
  const a = (x1 - x0) / 2;
  const steps = [0, 0.13, 0.26, 0.38, 0.45, 0.52, 0.6, 0.7, 0.8, 0.88, 0.93, 0.965, 0.985, 0.995, 1];
  const line = [...steps.slice(1).reverse().map((v) => -v), ...steps];
  const n = line.length - 1;
  const at = (i: number, j: number, under: number): V3 => {
    const u = line[i];
    const v = line[j];
    // Rounded corners: each side pulls in where the other one ends.
    const x = a * u * (1 - 0.075 * v ** 8);
    const z = half * v * (1 - 0.075 * u ** 8);
    const edge = Math.max(0, (Math.max(Math.abs(u), Math.abs(v)) - 0.88) / 0.12);
    const rib = [-0.52, 0, 0.52].reduce((sum, m) => sum + Math.exp(-(((v - m) / 0.12) ** 4)), 0) * 0.012 * Math.max(0, 1 - u ** 6) * (1 - edge);
    const y = top - 0.012 - 0.05 * u * u - 0.02 * v * v + rib - 0.06 * edge * edge;
    return [cx + x, y - under, z];
  };
  const key = `${x0.toFixed(3)}:${x1.toFixed(3)}:${half.toFixed(3)}:${top.toFixed(3)}`;
  return {
    outside: cached(`roof-out:${key}`, () => surface(n, n, (i, j) => at(i, n - j, 0))),
    inside: cached(`roof-in:${key}`, () => surface(n, n, (i, j) => at(i, j, 0.012))),
  };
}

/** Folding two-post frame behind the seat with the blue sun roof. */
function Canopy({ L }: { L: Layout }) {
  const mats = useMats();
  const { q, rearX: X, height: top } = L;
  const z = Math.min(0.56 * q, L.rear.z - L.rear.widthM / 2 - 0.06);
  const foot = 1.02 * q;
  const arch = top - 0.2;
  const px = X - 0.06 * q;
  const roof = roofShell(X - 0.52 * q, X + 1.0 * q, 0.66 * q, top);
  const hinge = foot + 0.3 * q;
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.2 * q, 0.2 * q, 0.09, 0.02)} material={mats.blackGloss} position={[px, foot, s * z]} />
          <Bolts at={([[-0.06, -0.05], [0.06, -0.05], [-0.06, 0.05], [0.06, 0.05]] as const).map(([dx, dy]): V3 => [px + dx, foot + dy, s * (z + 0.046)])} radius={0.013} />
          <mesh geometry={geo.box(0.085, arch - foot - 0.1, 0.06, 0.014)} material={mats.blackGloss} position={[px, (arch + foot - 0.1) / 2, s * z]} />
          {/* hinge where the frame folds back */}
          {zs.map((e) => (
            <mesh key={e} geometry={plate([[px - 0.075, hinge - 0.1, 0.02], [px + 0.055, hinge - 0.1, 0.02], [px + 0.055, hinge + 0.1, 0.02], [px - 0.035, hinge + 0.1, 0.03], [px - 0.095, hinge + 0.01, 0.04]], 0.009, { bevel: 0.002 })} material={mats.blackGloss} position={[0, 0, s * z + e * 0.0355]} />
          ))}
          <mesh geometry={geo.cylZ(0.015, 0.1, 20)} material={mats.steel} position={[px - 0.012, hinge + 0.035, s * z]} />
          <mesh geometry={geo.cylZ(0.011, 0.1, 6)} material={mats.steel} position={[px - 0.05, hinge - 0.035, s * z]} />
          {/* corner of the arch */}
          <mesh geometry={sheet(arcPoints(0, 0, 0.16, 0, 90, 8), 0.05, 0.085)} material={mats.blackGloss} position={[px, arch - 0.16, s * (z - 0.135)]} rotation={[0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0]} />
          {/* gusset and rail that carry the roof */}
          <mesh geometry={plate([[px - 0.044, arch - 0.3, 0.02], [px + 0.046, arch - 0.3, 0.02], [px + 0.075, arch - 0.17, 0.1], [px + 0.3 * q, top - 0.125, 0.1], [px + 0.34 * q, top - 0.075, 0.01], [px - 0.2 * q, top - 0.075, 0.01], [px - 0.2 * q, top - 0.12, 0.02], [px - 0.05, top - 0.15, 0.04]], 0.07, { bevel: 0.006 })} material={mats.blackGloss} position={[0, 0, s * z]} />
          <mesh geometry={geo.box(1.06 * q, 0.034, 0.05, 0.006)} material={mats.blackGloss} position={[px + 0.28 * q, top - 0.074, s * z]} />
          <Bolts at={([[-0.012, arch - 0.27], [-0.012, arch - 0.2]] as const).map(([dx, y]): V3 => [px + dx, y, s * (z + 0.037)])} radius={0.01} />
        </group>
      ))}
      <mesh geometry={geo.box(0.085, 0.055, 2 * z - 0.26, 0.012)} material={mats.blackGloss} position={[px, arch, 0]} />
      <mesh geometry={roof.outside} material={mats.paint} />
      <mesh geometry={roof.inside} material={mats.paint} />
      {/* round work lamp behind the right post */}
      <group position={[px - 0.17 * q, foot + 0.2 * q, z]}>
        <Rail radius={0.009} points={[[0.12 * q, -0.1 * q, 0], [0.05 * q, -0.1 * q, 0], [0.01 * q, -0.06 * q, 0], [0, 0, 0]]} />
        <mesh geometry={lathe([[0.02, -0.055], [0.045, -0.04], [0.06, -0.012], [0.062, 0.02], [0.056, 0.026]], 32)} material={mats.trim} rotation={[0, -Math.PI / 2, 0]} />
        <mesh geometry={geo.cylZ(0.054, 0.012, 32)} material={mats.lamp} position={[-0.021, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
      </group>
    </group>
  );
}

/** Optional roll-over bar of the VEER 3000. */
function RopsBar({ L }: { L: Layout }) {
  const mats = useMats();
  const x = L.rearX - 0.3 * L.q;
  const z = L.rear.z - L.rear.widthM / 2 - 0.05;
  return (
    <group>
      {zs.map((s) => (
        <group key={s}>
          <mesh geometry={geo.box(0.06, 1.28, 0.045, 0.012)} material={mats.blackGloss} position={[x, 1.2, s * z]} />
          <mesh geometry={geo.box(0.12, 0.14, 0.07, 0.015)} material={mats.blackGloss} position={[x + 0.02, 0.64, s * z]} />
          <mesh geometry={sheet(arcPoints(0, 0, 0.12, 0, 90, 8), 0.045, 0.06)} material={mats.blackGloss} position={[x, 1.84, s * (z - 0.1)]} rotation={[0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0]} />
        </group>
      ))}
      <mesh geometry={geo.box(0.06, 0.045, 2 * z - 0.18, 0.012)} material={mats.blackGloss} position={[x, 1.94, 0]} />
    </group>
  );
}

/** Blue roof of the cab: a crest along each side, lower in the middle, falling towards the edges. */
function cabRoof(x0: number, x1: number, half: number, base: readonly [back: number, front: number], top: number): BufferGeometry {
  const xs = [0, 0.02, 0.06, 0.12, 0.2, 0.32, 0.46, 0.6, 0.72, 0.82, 0.9, 0.95, 0.985, 1];
  const zs21 = Array.from({ length: 33 }, (_, i) => i / 16 - 1);
  const n = xs.length - 1;
  return cached(`cab-roof:${x0.toFixed(3)}:${x1.toFixed(3)}:${half}:${base.map((v) => v.toFixed(3))}:${top.toFixed(3)}`, () =>
    surface(n, 32, (i, j) => {
      const u = xs[i]; // 0 = back, 1 = front
      const v = -zs21[j];
      const z = half * v * (1 - 0.07 * (2 * u - 1) ** 8);
      const w = Math.abs(v);
      const crest = w < 0.62 ? 0.66 + 0.34 * Math.sin((Math.PI / 2) * Math.max(0, (w - 0.2) / 0.42)) ** 2 : 1 - ((w - 0.62) / 0.38) ** 2.4;
      const along = Math.min(1, (u / 0.2) ** 0.7) * (u > 0.72 ? 1 - ((u - 0.72) / 0.28) ** 2.2 * 0.86 : 1);
      const low = base[0] + (base[1] - base[0]) * u;
      return [x0 + (x1 - x0) * u, low + (top - low) * crest * along, z];
    }),
  );
}

/** ACE 100: glazed cab that stands on the mudguards, with a blue roof, work lamps, mirrors and wiper. */
function Cabin({ L, beacon }: { L: Layout; beacon: boolean }) {
  const mats = useMats();
  const { hood: H, rearX: X, height: top, floorY: Y, rear: W } = L;
  const back = X - 0.46;
  const front = H.dash + 0.1;
  const sill = H.cowlY + 0.02;
  const eave = top - 0.27;
  const wind: Corner[] = [[front + 0.03, sill], [front + 0.01, sill + 0.4], [front - 0.08, eave - 0.02]];
  // The sides end in an arch just above the mudguards.
  const guard = W.r + 0.07;
  const arch = (r: number, from: number, to: number, n: number): Corner[] => arcPoints(X, W.r, r, from, to, n);
  const angle = (r: number, x: number) => (Math.acos((x - X) / r) * 180) / Math.PI;
  const r0 = guard + 0.012;
  const r1 = guard + 0.068;
  const floor = (r: number, y: number) => (Math.asin((y - W.r) / r) * 180) / Math.PI;
  return (
    <group>
      <CabShell
        outline={[...arch(r0, angle(r0, back), floor(r0, Y), 18), [front + 0.02, Y, 0.04], [front + 0.04, sill], [front + 0.01, sill + 0.42], [front - 0.08, eave, 0.05], [back + 0.04, eave, 0.06]]}
        windows={[
          [...arch(r1, angle(r1, back + 0.07), angle(r1, X + 0.12), 8), [X + 0.12, eave - 0.07, 0.04], [back + 0.1, eave - 0.07, 0.05]],
          [...arch(r1, angle(r1, X + 0.2), floor(r1, Y + 0.07), 12), [front - 0.04, Y + 0.07, 0.04], [front - 0.03, sill], [front - 0.06, sill + 0.4], [front - 0.14, eave - 0.07, 0.04], [X + 0.2, eave - 0.07, 0.04]],
        ]}
        halfWidth={[Y, 0.68, eave, 0.63]}
        post={0.055}
        glazing={[wind, [[back + 0.015, 1.5], [back + 0.045, eave - 0.02]]]}
        frames="trim"
      />
      {/* bulkhead under the windscreen, lower panel at the back */}
      <mesh geometry={geo.box(0.05, sill - Y, 1.24, 0.015)} material={mats.trim} position={[front, (sill + Y) / 2, 0]} />
      <mesh geometry={geo.box(0.04, 0.44, 0.96, 0.012)} material={mats.trim} position={[back + 0.02, 1.29, 0]} />
      {/* hinges and handle of the door */}
      {zs.map((s) => (
        <group key={`d${s}`}>
          {[1.78, 2.28].map((y) => (
            <mesh key={y} geometry={geo.box(0.055, 0.07, 0.022, 0.006)} material={mats.blackGloss} position={[X + 0.165, y, s * (0.672 - (y - Y) * 0.029)]} />
          ))}
          <mesh geometry={geo.box(0.11, 0.028, 0.03, 0.008)} material={mats.blackGloss} position={[front - 0.1, 1.5, s * 0.668]} />
        </group>
      ))}
      {/* roof: black tray that carries the lamps, blue shell on top */}
      <mesh
        geometry={plate([[back - 0.15, eave - 0.005, 0.03], [front + 0.1, eave - 0.015, 0.05], [front + 0.235, eave + 0.02, 0.04], [front + 0.265, eave + 0.1, 0.05], [front + 0.2, eave + 0.175, 0.03], [back - 0.13, eave + 0.13, 0.04]], 1.5, { bevel: 0.035 })}
        material={mats.trim}
      />
      <mesh geometry={cabRoof(back - 0.135, front + 0.205, 0.742, [eave + 0.129, eave + 0.1745], top)} material={mats.paint} />
      {/* air vents of the HVAC in the side of the tray */}
      {zs.map((s) => [0, 1, 2, 3].map((i) => <mesh key={`v${s}${i}`} geometry={geo.box(0.022, 0.06, 0.006, 0.002)} material={mats.graphite} position={[back + 0.14 + i * 0.036, eave + 0.062, s * 0.751]} />))}
      {zs.map((s) => (
        <group key={s}>
          {/* deep lamps in the front of the tray */}
          <group position={[front + 0.243, eave + 0.058, s * 0.46]} rotation={[0, Math.PI / 2, 0]}>
            <mesh geometry={plate([[-0.115, -0.048, 0.02], [0.115, -0.048, 0.02], [0.115, 0.048, 0.02], [-0.115, 0.048, 0.02]], 0.05, { bevel: 0.012 })} material={mats.blackGloss} />
            <group position={[0, 0, 0.0262]}>
              <CanvasDecal id="head-lamp" width={0.15} height={0.07} px={256} draw={drawHeadLamp} />
            </group>
            <mesh geometry={geo.cylZ(0.009, 0.004, 16)} material={mats.lamp} position={[0, 0, 0.027]} />
          </group>
          <WorkLamp position={[back - 0.15, eave + 0.06, s * 0.42]} yaw={Math.PI} size={[0.05, 0.08, 0.14]} />
          <Rail radius={0.011} points={[[front + 0.06, eave + 0.0, s * 0.7], [front + 0.11, eave - 0.01, s * 0.82], [front + 0.11, eave - 0.05, s * 0.9], [front + 0.11, eave - 0.2, s * 0.91]]} />
          <Mirror position={[front + 0.1, eave - 0.3, s * 0.91]} height={0.3} width={0.17} yaw={s * 0.22} />
        </group>
      ))}
      {/* wiper, hung from the top of the windscreen */}
      <mesh geometry={geo.box(0.05, 0.035, 0.07, 0.01)} material={mats.trim} position={[front - 0.045, eave - 0.06, -0.06]} />
      <Strut from={[front - 0.03, eave - 0.07, -0.06]} to={[front + 0.036, sill + 0.34, -0.3]} radius={0.006} material={mats.trim} />
      <Strut from={[front + 0.0, sill + 0.62, -0.17]} to={[front + 0.05, sill + 0.12, -0.39]} radius={0.0075} material={mats.trim} />
      <Beacon position={[back + 0.2, top - 0.075, -0.16]} on={beacon} />
      {/* floor between the mudguards and the bulkhead */}
      <mesh geometry={geo.box(front - X - guard - 0.03, 0.02, 1.2, 0.005)} material={mats.checker} position={[(front + X + guard + 0.03) / 2, Y + 0.012, 0]} />
    </group>
  );
}
