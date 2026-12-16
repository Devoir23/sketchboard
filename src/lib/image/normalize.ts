import { BoardError, type Mode, type Raster } from "@/lib/types";

const MIN_SIDE = 64;
const DEFAULT_MAX_SIDE = 1024;
const COLOUR_SATURATION = 0.15;
const LINE_SHARE = 0.85;
const NEAR_EXTREME = 40;

function flattenOnWhite(r: Raster): Raster {
  const data = new Uint8ClampedArray(r.data.length);
  for (let i = 0; i < r.data.length; i += 4) {
    const a = r.data[i + 3] / 255;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(r.data[i + c] * a + 255 * (1 - a));
    data[i + 3] = 255;
  }
  return { width: r.width, height: r.height, data };
}

function boxResize(r: Raster, w: number, h: number): Raster {
  const out = new Uint8ClampedArray(w * h * 4);
  const sx = r.width / w;
  const sy = r.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.min(r.height, Math.ceil((y + 1) * sy)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.min(r.width, Math.ceil((x + 1) * sx)));
      let rr = 0, gg = 0, bb = 0, n = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const k = (j * r.width + i) * 4;
          rr += r.data[k]; gg += r.data[k + 1]; bb += r.data[k + 2]; n++;
        }
      const o = (y * w + x) * 4;
      out[o] = Math.round(rr / n); out[o + 1] = Math.round(gg / n);
      out[o + 2] = Math.round(bb / n); out[o + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

export function detectMode(r: Raster): Mode {
  const n = r.width * r.height;
  let satSum = 0;
  let extreme = 0;
  for (let i = 0; i < n; i++) {
    const R = r.data[i * 4], G = r.data[i * 4 + 1], B = r.data[i * 4 + 2];
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    satSum += max === 0 ? 0 : (max - min) / max;
    const grey = (R + G + B) / 3;
    if (grey >= 255 - NEAR_EXTREME || grey <= NEAR_EXTREME) extreme++;
  }
  if (satSum / n > COLOUR_SATURATION) return "colour";
  return extreme / n >= LINE_SHARE ? "line" : "tonal";
}

export function normalize(r: Raster, maxSide: number = DEFAULT_MAX_SIDE): { raster: Raster; mode: Mode } {
  if (Math.min(r.width, r.height) < MIN_SIDE) throw new BoardError("too-small");
  let raster = flattenOnWhite(r);
  const longSide = Math.max(raster.width, raster.height);
  if (longSide > maxSide) {
    const scale = maxSide / longSide;
    raster = boxResize(raster, Math.max(1, Math.round(raster.width * scale)), Math.max(1, Math.round(raster.height * scale)));
  }
  return { raster, mode: detectMode(raster) };
}
