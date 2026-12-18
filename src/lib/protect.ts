/**
 * The drawings, the 3D machines, the pictures and the films are on the site to be looked at:
 * no menu to save or copy them (right click, a long press on a phone), no dragging them out,
 * no saving the page with Ctrl+S, and nothing of them on paper (print rules in global.css).
 * This stops the everyday ways of taking them; a screenshot it cannot stop.
 */
const GUARDED = 'canvas, img, video, picture, svg, [data-protected]';

const guarded = (target: EventTarget | null) => target instanceof Element && target.closest(GUARDED) !== null;

export function protectMedia(): void {
  addEventListener('contextmenu', (e) => guarded(e.target) && e.preventDefault(), true);
  addEventListener('dragstart', (e) => guarded(e.target) && e.preventDefault(), true);
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault();
  });
}
