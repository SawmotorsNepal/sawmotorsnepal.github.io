import { useMemo } from 'react';
import type { DriveType, TractorModel } from '../../data/tractors';
import { tractorLayout } from '../canvas/machines/tractor/tractorLayout';

/** The picture covers 4.7 × 2.95 m for every model, so sizes can be compared by eye. */
const W = 470;
const H = 295;

/**
 * Side view of a tractor, drawn from the same proportions as the 3D model. Tyres, frame and
 * canopy take the text colour; the hood and the mudguards use `--body`.
 */
export function TractorSilhouette({ model, drive }: { model: TractorModel; drive: DriveType }) {
  const L = useMemo(() => tractorLayout(model, drive), [model, drive]);
  const { hood: h, q } = L;
  const mid = (L.frontEnd + L.rearEnd) / 2;
  const x = (m: number) => +(W / 2 + (m - mid) * 100).toFixed(1);
  const y = (m: number) => +(H - 5 - m * 100).toFixed(1);
  const path = (points: readonly (readonly [number, number])[]) => `M${points.map(([a, b]) => `${x(a)} ${y(b)}`).join('L')}Z`;
  const length = h.nose - h.dash;
  const U = (u: number) => h.nose - u * length;
  const { station, fender } = model.look;
  const R = L.rear.r + (L.compact ? 0.05 : 0.07);
  const seat = L.rearX + 0.2 * q;
  const { weights } = model.look;
  const carrier = !/^No/.test(model.drives[drive]?.frontWeight ?? 'No');
  /** Front end of the two light NG tractors. */
  const plain = L.light?.front;
  const low = L.floorY - 0.02;
  const arc = (r: number, from: number, to: number, n: number): [number, number][] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
      return [L.rearX + r * Math.cos(a), L.rear.r + r * Math.sin(a)];
    });
  // Side plate of the mudguard, seen behind and above the tyre
  const guard: [number, number][] =
    fender === 'round'
      ? [[L.rearX + R * 0.9, low], ...arc(R, 14, station === 'cabin' ? 150 : 138, 22), [L.rearX - 0.1 * q, L.rear.r + 0.28 * q], [L.rearX + 0.3 * q, low]]
      : [[L.rearX + 0.6 * q, low], [L.rearX + 0.66 * q, L.fenderY - 0.3 * q], [L.rearX + 0.5 * q, L.fenderY], [L.rearX - 0.48 * q, L.fenderY], [L.rearX - 0.69 * q, L.fenderY - 0.2 * q], [L.rearX - 0.6 * q, L.fenderY - 0.26 * q], [L.rearX, L.rear.r]];
  return (
    <svg className="silhouette" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Side view of the ${model.name}, to scale`}>
      {/* driveline, front frame, linkage */}
      <path d={path([[L.rearX - 0.3 * q, 0.5 * q], [L.rearX - 0.28 * q, 0.95 * q], [h.dash, 0.95 * q], [h.nose - 0.1 * q, 1.0 * q], [h.nose, 0.62 * q], [h.nose - 0.3 * q, 0.45 * q], [h.dash, 0.44 * q]])} />
      <path d={path([[L.link.x, L.link.y + 0.04], [L.rearEnd, L.link.y + 0.22 * q], [L.rearEnd, L.link.y + 0.15 * q], [L.link.x, L.link.y - 0.05]])} />
      {/* hanging weights where they are standard, otherwise the bare carrier or the tow hook */}
      {plain === 'bumper' ? (
        <path d={path([[h.nose - 0.4, 0.74], [h.nose, 0.76], [L.frontEnd - 0.1, 0.9], [L.frontEnd, 0.91], [L.frontEnd, 0.75], [h.nose - 0.02, 0.59], [h.nose - 0.4, 0.62]])} />
      ) : plain === 'plate' ? (
        <rect x={x(h.nose - 0.28)} y={y(0.735)} width={30} height={14} rx="3" />
      ) : weights.standard && carrier ? (
        <rect x={x(h.nose)} y={y(0.75 * q)} width={(L.frontEnd - h.nose) * 100} height={0.3 * q * 100} rx="4" />
      ) : (
        <rect x={x(h.nose - 0.02)} y={y(0.68 * q)} width={(carrier ? 0.2 : 0.16) * q * 100} height={(carrier ? 0.13 : 0.08) * q * 100} rx="3" />
      )}
      {/* hood */}
      <path
        className="silhouette__body"
        d={path([[h.nose, h.chinY], [h.nose, h.noseY - 0.06], [U(0.06), h.noseY], [U(0.3), h.noseY + 0.08 * q], [U(0.6), h.topY], [U(0.82), h.topY + 0.02], [U(0.92), h.cowlY], [U(1), h.cowlY - 0.06], [U(1.02), h.bellyY], [U(0.5), h.bellyY], [U(0.36), h.bellyY - 0.12 * q], [U(0.24), h.chinY]])}
      />
      <path d={path([[h.nose + 0.02, h.chinY + 0.12 * q], [h.nose + 0.02, h.noseY - 0.19 * q], [U(0.13), h.noseY - 0.19 * q], [U(0.13), h.chinY + 0.12 * q]])} />
      {!L.compact && <rect className="silhouette__lamp" x={x(h.nose - 0.175 * q)} y={y(h.noseY - 0.012 * q)} width={0.2 * q * 100} height={0.158 * q * 100} rx="4" />}
      {/* steering wheel, seat */}
      <path d={`M${x(h.dash + 0.04)} ${y(h.cowlY - 0.05)}L${x(h.dash - 0.1 * q)} ${y(h.cowlY + 0.14 * q)}M${x(h.dash - 0.2 * q)} ${y(h.cowlY + 0.08 * q)}L${x(h.dash + 0.0 * q)} ${y(h.cowlY + 0.2 * q)}`} fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <path d={path([[seat + 0.26, 1.14 * q], [seat - 0.2, 1.14 * q], [seat - 0.32, 1.72 * q], [seat - 0.22, 1.74 * q], [seat - 0.1, 1.26 * q], [seat + 0.26, 1.24 * q]])} />
      {/* station */}
      {station === 'canopy' && (
        <>
          <rect x={x(L.rearX - 0.1 * q)} y={y(L.height - 0.1)} width="8" height={(L.height - 1.1 * q) * 100} />
          <path className="silhouette__body" d={path([[L.rearX - 0.5 * q, L.height - 0.1], [L.rearX - 0.3 * q, L.height - 0.03], [L.rearX + 0.24 * q, L.height], [L.rearX + 0.98 * q, L.height - 0.1], [L.rearX + 0.98 * q, L.height - 0.15], [L.rearX - 0.5 * q, L.height - 0.15]])} />
        </>
      )}
      {station === 'cabin' && (
        <>
          <path d={`${path([[L.rearX - 0.46, 1.3], [L.rearX - 0.42, L.height - 0.22], [h.dash + 0.02, L.height - 0.22], [h.dash + 0.14, h.cowlY], [h.dash + 0.12, 0.8], [L.rearX + 0.7, 0.8], [L.rearX + 0.6, 1.3]])}${path([[L.rearX - 0.38, 1.46], [L.rearX + 0.22, 1.46], [L.rearX + 0.22, L.height - 0.34], [L.rearX - 0.35, L.height - 0.34]])}${path([[L.rearX + 0.3, 1.46], [h.dash + 0.06, h.cowlY + 0.04], [h.dash - 0.05, L.height - 0.34], [L.rearX + 0.3, L.height - 0.34]])}`} fillRule="evenodd" />
          <path className="silhouette__body" d={path([[L.rearX - 0.6, L.height - 0.22], [L.rearX - 0.5, L.height - 0.05], [L.rearX - 0.2, L.height], [h.dash - 0.2, L.height - 0.02], [h.dash + 0.3, L.height - 0.12], [h.dash + 0.3, L.height - 0.22]])} />
        </>
      )}
      {!L.compact && (
        <path d={`M${x(L.stack.x)} ${y(h.bellyY)}V${y(L.stack.top - 0.08)}q0 -8 10 -8`} fill="none" stroke="currentColor" strokeWidth="7" />
      )}
      {!L.compact && station !== 'cabin' && <rect x={x(L.stack.x) - 8} y={y(h.topY + 0.42 * q)} width="16" height={0.5 * q * 100} rx="4" />}
      {/* mudguard, then the wheels in front of it */}
      <path className="silhouette__body" d={path(guard)} />
      <Wheel cx={x(L.frontX)} cy={y(L.front.r)} r={L.front.r * 100} rim={L.front.rimRatio} lugs={drive === '4wd'} />
      <Wheel cx={x(L.rearX)} cy={y(L.rear.r)} r={L.rear.r * 100} rim={L.rear.rimRatio} lugs />
      <path d={`M0 ${H - 4.5}H${W}`} stroke="currentColor" strokeWidth="1" opacity="0.35" />
    </svg>
  );
}

/** Tyre with its lugs cut into the rim line; the discs show the ground colour. */
function Wheel({ cx, cy, r, rim, lugs }: { cx: number; cy: number; r: number; rim: number; lugs: boolean }) {
  const inner = r * rim * 0.94;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r - (lugs ? 2 : 0)} />
      {lugs && <circle cx={cx} cy={cy} r={r - 2} fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray={`${(r * 0.1).toFixed(1)} ${(r * 0.1).toFixed(1)}`} />}
      <circle cx={cx} cy={cy} r={inner} className="silhouette__disc" />
      <circle cx={cx} cy={cy} r={inner * 0.82} fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.4" />
      <circle cx={cx} cy={cy} r={r * 0.15} />
    </g>
  );
}
