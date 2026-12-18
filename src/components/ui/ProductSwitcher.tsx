import type { CSSProperties } from 'react';
import { BRANDS } from '../../data/brands';
import { MACHINES } from '../../data/machines';
import { openProduct, useBrand } from '../../lib/navigate';
import { useExperienceStore } from '../../store/useExperienceStore';

/**
 * The categories of the brand on stage. EVERY click (including re-clicking the active
 * machine) goes through `selectProduct`, which resets state + scroll + camera + rig to
 * Chapter 1.
 */
export function ProductSwitcher() {
  const active = useExperienceStore((s) => s.activeProduct);
  const brand = useBrand();
  return (
    <div className="switcher" style={{ '--count': BRANDS[brand].order.length } as CSSProperties} role="tablist" aria-label={`Select ${BRANDS[brand].name} machine`}>
      {BRANDS[brand].order.map((id) => {
        const m = MACHINES[id];
        return (
          <button key={id} role="tab" data-named={m.kind === 'crane' ? '' : undefined} aria-selected={active === id} aria-label={`${m.model}, ${m.type}`} className={`switcher__btn ${active === id ? 'is-active' : ''}`} onClick={() => openProduct(id)}>
            <span className="switcher__model">{m.model}</span>
            <span className="switcher__short" aria-hidden="true">
              {m.short}
            </span>
            <span className="switcher__type">{m.type}</span>
          </button>
        );
      })}
    </div>
  );
}
