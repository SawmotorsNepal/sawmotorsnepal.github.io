/**
 * Writes H.264 frames from a VideoEncoder into a plain MP4 file with its index in front, so
 * browsers start playing before the file is complete. One video track, constant frame rate.
 */
export interface Sample {
  data: Uint8Array;
  key: boolean;
}

/**
 * Players read films below 720 lines with the colours of standard definition (BT.601) and
 * larger ones with those of HD (BT.709), whatever the file says.
 */
export const isSmall = (height: number): boolean => height < 720;

/** RGBA picture as 4:2:0 in the colours of standard definition. Browsers always convert to those of HD. */
export function standardColours({ data, width, height }: ImageData): Uint8Array<ArrayBuffer> {
  const luma = width * height;
  const out = new Uint8Array(luma * 1.5);
  for (let i = 0; i < luma; i++) out[i] = Math.round(16 + 0.25679 * data[i * 4] + 0.50413 * data[i * 4 + 1] + 0.09791 * data[i * 4 + 2]);
  for (let y = 0, c = luma; y < height; y += 2) {
    for (let x = 0; x < width; x += 2, c++) {
      const corner = (y * width + x) * 4;
      const mean = (k: number) => (data[corner + k] + data[corner + 4 + k] + data[corner + width * 4 + k] + data[corner + width * 4 + 4 + k]) / 4;
      const [r, g, b] = [mean(0), mean(1), mean(2)];
      out[c] = Math.round(128 - 0.14822 * r - 0.29099 * g + 0.43922 * b);
      out[c + luma / 4] = Math.round(128 + 0.43922 * r - 0.36779 * g - 0.07143 * b);
    }
  }
  return out;
}

const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u32 = (...n: number[]) => new Uint8Array(n.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]));
const u16 = (...n: number[]) => new Uint8Array(n.flatMap((v) => [(v >>> 8) & 255, v & 255]));
const zeros = (n: number) => new Uint8Array(n);

function join(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const box = (type: string, ...parts: Uint8Array[]) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
const full = (type: string, flags: number, ...parts: Uint8Array[]) => box(type, u32(flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function mp4({ width, height, fps, config, samples }: { width: number; height: number; fps: number; config: Uint8Array; samples: readonly Sample[] }): Uint8Array<ArrayBuffer> {
  const scale = fps * 512;
  const duration = samples.length * 512;
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  const avc1 = box(
    'avc1',
    zeros(6),
    u16(1),
    zeros(16),
    u16(width, height),
    u32(0x480000, 0x480000, 0),
    u16(1),
    zeros(32),
    u16(24, 0xffff),
    box('avcC', config),
    // Primaries and transfer of BT.709, the matrix that was really used, studio range
    box('colr', text('nclx'), u16(1, 1, isSmall(height) ? 6 : 1), zeros(1)),
  );
  const moov = (offset: number) =>
    box(
      'moov',
      full('mvhd', 0, u32(0, 0, scale, duration, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
      box(
        'trak',
        full('tkhd', 3, u32(0, 0, 1, 0, duration), zeros(8), u16(0, 0, 0, 0), MATRIX, u32(width << 16, height << 16)),
        box(
          'mdia',
          full('mdhd', 0, u32(0, 0, scale, duration), u16(0x55c4, 0)),
          full('hdlr', 0, u32(0), text('vide'), zeros(12), text('VideoHandler\0')),
          box(
            'minf',
            full('vmhd', 1, zeros(8)),
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box(
              'stbl',
              full('stsd', 0, u32(1), avc1),
              full('stts', 0, u32(1, samples.length, 512)),
              full('stss', 0, u32(keys.length, ...keys)),
              full('stsc', 0, u32(1, 1, samples.length, 1)),
              full('stsz', 0, u32(0, samples.length, ...samples.map((s) => s.data.length))),
              full('stco', 0, u32(1, offset)),
            ),
          ),
        ),
      ),
    );
  const head = ftyp.length + moov(0).length + 8;
  return join([ftyp, moov(head), box('mdat', ...samples.map((s) => s.data))]);
}
