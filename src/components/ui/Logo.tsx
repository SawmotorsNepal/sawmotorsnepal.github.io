import formaUrl from '../../assets/brand/forma-logo.svg';
import aceUrl from '../../assets/brand/ace-logo.svg';
import { ACE_LOGO } from '../../brand/aceLogo';
import { LOGO } from '../../brand/logo';
import { BRANDS, type BrandId } from '../../data/brands';

const ART = { forma: { url: formaUrl, ...LOGO }, ace: { url: aceUrl, ...ACE_LOGO } };

/** Brand logos as printed on the leaflets (vector, so they are sharp at every size). */
export function Logo({ brand = 'forma', className = '' }: { brand?: BrandId; className?: string }) {
  const { url, width, height } = ART[brand];
  return <img className={`logo logo--${brand} ${className}`} src={url} alt={BRANDS[brand].name} width={width} height={Math.round(height)} draggable={false} />;
}
