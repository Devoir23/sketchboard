import { deflateSync, crc32 } from "node:zlib";

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Minimal RGB PNG encoder, used only by the stub provider. */
export function encodePng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]));
}

/** A fixed circle-and-box drawing, so the app can be developed without an image-generation key. */
export function stubSketch(): Uint8Array {
  const size = 512;
  const px = new Uint8Array(size * size * 3).fill(255);
  const set = (x: number, y: number, v: number) => { const i = (y * size + x) * 3; px[i] = px[i + 1] = px[i + 2] = v; };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 190, y - 220);
      if (d <= 120) set(x, y, d > 112 ? 20 : 70);
      else if (x >= 310 && x <= 460 && y >= 260 && y <= 400) set(x, y, x < 314 || x > 456 || y < 264 || y > 396 ? 20 : 150);
    }
  return encodePng(size, size, px);
}
