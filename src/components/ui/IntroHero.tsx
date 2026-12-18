import type { CSSProperties } from 'react';
import { BRANDS } from '../../data/brands';
import { BRAND, cardMeta, fmt, headlineFigure, MACHINES, type MachineSpec } from '../../data/machines';
import { openProduct, useBrand } from '../../lib/navigate';
import { useExperienceStore } from '../../store/useExperienceStore';
import { Arrow } from './icons';
import { SearchButton } from './Search';

const cardName = (m: MachineSpec) => (m.kind === 'tractor' || m.kind === 'crane' ? m.type : fmt.name(m.name.replace(`${BRAND.name} `, '')));
const cardKind = (m: MachineSpec) => {
  if (m.kind === 'crane') return `${m.models.length} cranes, 4x4 pick & carry`;
  if (m.kind !== 'tractor') return m.title;
  const drives = [...new Set(m.models.flatMap((t) => Object.keys(t.drives)))];
  return `${m.models.length === 1 ? '1 tractor' : `${m.models.length} tractors`}, ${drives.length > 1 ? '2WD or 4WD' : drives[0].toUpperCase()}`;
};

/** Landing screen of a brand, above Chapter 1. Its cards also obey the Chapter-1 rule. */
export function IntroHero() {
  const active = useExperienceStore((s) => s.activeProduct);
  const brand = BRANDS[useBrand()];

  return (
    <section id="intro" className="intro" data-brand={brand.id}>
      <div className="intro__copy" key={brand.id}>
        <h1 className="intro__title">
          <span className="intro__title-main t-display">{brand.headline[0]}</span> <span className="intro__title-alt t-display">{brand.headline[1]}</span>
        </h1>
        <p className="intro__lede">{brand.lede}</p>
        <p className="intro__proof">{brand.proof}</p>
      </div>

      <SearchButton className="intro__search" />
      <div className="cards" data-count={brand.order.length} style={{ '--count': brand.order.length } as CSSProperties} role="group" aria-label="Choose a machine">
        {brand.order.map((id) => {
          const m = MACHINES[id];
          const h = headlineFigure(m);
          return (
            <button key={id} className={`card ${active === id ? 'is-active' : ''}`} onClick={() => openProduct(id)}>
              <span className="card__name">
                {m.kind !== 'tractor' && <span className="card__brand">{BRAND.name} </span>}
                {cardName(m)}
              </span>
              <Arrow className="card__arrow" />
              <span className="card__kind">{cardKind(m)}</span>
              <span className="card__figure t-figure">
                {h.value}
                <small>{h.label}</small>
              </span>
              <span className="card__meta">{cardMeta(m)}</span>
            </button>
          );
        })}
      </div>

      <div className="scroll-cue" aria-hidden="true">
        <span />
        Scroll
      </div>
    </section>
  );
}
