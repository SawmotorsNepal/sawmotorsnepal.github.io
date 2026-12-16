import { CanvasTexture, RepeatWrapping, SRGBColorSpace, NoColorSpace, type Texture } from 'three';

/**
 * Procedural textures generated on a 2D canvas at runtime — no image downloads.
 * Each factory returns a new texture; owners dispose them on unmount.
 */

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

/** Black / white diagonal hazard chevrons (bumpers, counterweight, hook block, sheave plates). */
export function hazardStripeTexture(): Texture {
  const { c, ctx } = canvas(1024, 1024);
  ctx.scale(4, 4);
  ctx.fillStyle = '#eceee9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#141517';
  // 4 stripes per tile, 45°, seamless when repeated.
  for (let i = -4; i < 8; i++) {
    ctx.beginPath();
    const x = i * 64;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 32 + 256, 256);
    ctx.lineTo(x + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

/** Diamond (checker) tread-plate height map, used as a bump map on decks and steps. */
export function checkerPlateBump(): Texture {
  const { c, ctx } = canvas(512, 512);
  ctx.scale(4, 4);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 128);
  const lozenge = (cx: number, cy: number, angle: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-14, 0, 14, 0);
    g.addColorStop(0, '#333');
    g.addColorStop(0.5, '#fff');
    g.addColorStop(1, '#333');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      lozenge(32 + x * 64, 32 + y * 64, Math.PI / 4);
      lozenge(x * 64, y * 64, -Math.PI / 4);
      lozenge(64 + x * 64, y * 64, -Math.PI / 4);
      lozenge(x * 64, 64 + y * 64, -Math.PI / 4);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(6, 6);
  t.anisotropy = 16;
  return t;
}
