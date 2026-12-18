import { createElement, type ReactElement } from 'react';
import { SAW_PARTS, SAW_VIEWBOX, type SawNode } from '../../brand/sawLogo';

/**
 * SAW Motors logo (drawing in `brand/sawLogo.ts`), sharp at every size. It always stands on a
 * gold ground (`.on-saw`, `.saw-plate`). `assemble` plays the entrance of the original once:
 * the excavator arms swing in, the hands meet, the letters slide apart (see home.css).
 */
const { x, y, width, height } = SAW_VIEWBOX;

const draw = (node: SawNode, key: number): ReactElement => createElement(node.tag, { key, ...node.attrs }, node.children?.map(draw));

export function SawLogo({ className = '', assemble = false }: { className?: string; assemble?: boolean }) {
  return (
    <svg className={`saw ${assemble ? 'is-assembling' : ''} ${className}`} viewBox={`${x} ${y} ${width} ${height}`} role="img" aria-label="SAW Motors">
      {SAW_PARTS.map((part, i) => (
        <g key={i} className={`saw__part saw__${part.name}`} {...part.attrs}>
          {part.children.map(draw)}
        </g>
      ))}
    </svg>
  );
}
