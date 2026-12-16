import { BoardError, type Mode, type Raster } from "@/lib/types";

const MIN_SIDE = 64;
const DEFAULT_MAX_SIDE = 1024;
const COLOUR_SATURATION = 0.15;
const PAPER_TOLERANCE = 8;
const PAPER_MIN = 225; // grey level from which a pixel counts as paper when estimating the page tint
const MIN_PAPER_WEIGHT = 0.02;
const DARK_GREY = 80;
const LINE_DARK_SHARE = 0.7;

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

/**
 * Judged on the inked pixels only, so a white page does not dilute colour or hide pencil greys:
 * coloured when the ink is saturated, line art when the ink is mostly near-black, otherwise tonal.
 */
export function detectMode(r: Raster): Mode {
  let ink = 0, satSum = 0, dark = 0;
  for (let i = 0; i < r.width * r.height; i++) {
    const R = r.data[i * 4], G = r.data[i * 4 + 1], B = r.data[i * 4 + 2];
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    if (255 - min <= PAPER_TOLERANCE) continue;
    ink++;
    satSum += max === 0 ? 0 : (max - min) / max;
    if ((R + G + B) / 3 < DARK_GREY) dark++;
  }
  if (ink === 0) return "line";
  if (satSum / ink > COLOUR_SATURATION) return "colour";
  return dark / ink >= LINE_DARK_SHARE ? "line" : "tonal";
}

/** Sums over a (3 passes of a) truncated box window of the given radius; used for normalized convolution. */
function boxSums(src: Float32Array, w: number, h: number, rad: number): Float32Array {
  let cur = src;
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(cur.length);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = 0; x < Math.min(rad, w); x++) sum += cur[y * w + x];
      for (let x = 0; x < w; x++) {
        if (x + rad < w) sum += cur[y * w + x + rad];
        if (x - rad - 1 >= 0) sum -= cur[y * w + x - rad - 1];
        tmp[y * w + x] = sum;
      }
    }
    const out = new Float32Array(cur.length);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = 0; y < Math.min(rad, h); y++) sum += tmp[y * w + x];
      for (let y = 0; y < h; y++) {
        if (y + rad < h) sum += tmp[(y + rad) * w + x];
        if (y - rad - 1 >= 0) sum -= tmp[(y - rad - 1) * w + x];
        out[y * w + x] = sum;
      }
    }
    cur = out;
  }
  return cur;
}

/**
 * Pulls an off-white, vignetted or tinted page back to white so that paper tone is not mistaken for ink.
 * The page tint is estimated only from paper-like pixels, smoothed over a wide window; strokes and dark
 * areas are barely touched, and an image with no paper (a full-bleed painting) is left unchanged.
 */
export function flattenPaper(r: Raster): Raster {
  const { width: w, height: h } = r;
  const lum = new Float32Array(w * h), weight = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const l = r.data[i * 4] * 0.299 + r.data[i * 4 + 1] * 0.587 + r.data[i * 4 + 2] * 0.114;
    if (l >= PAPER_MIN) { lum[i] = l; weight[i] = 1; }
  }
  const rad = Math.max(4, Math.round(Math.max(w, h) / 40));
  const num = boxSums(lum, w, h, rad), den = boxSums(weight, w, h, rad);
  const maxScale = 255 / PAPER_MIN;
  const fullWeight = (2 * rad + 1) ** 4; // box weight over pure paper after two passes in two directions
  const data = new Uint8ClampedArray(r.data);
  for (let i = 0; i < w * h; i++) {
    if (den[i] < MIN_PAPER_WEIGHT * fullWeight) continue;
    const bg = num[i] / den[i];
    const scale = Math.min(maxScale, Math.max(1, 255 / bg));
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, Math.round(r.data[i * 4 + c] * scale));
  }
  return { width: w, height: h, data };
}

export function normalize(r: Raster, maxSide: number = DEFAULT_MAX_SIDE): { raster: Raster; mode: Mode } {
  if (Math.min(r.width, r.height) < MIN_SIDE) throw new BoardError("too-small");
  let raster = flattenOnWhite(r);
  const longSide = Math.max(raster.width, raster.height);
  if (longSide > maxSide) {
    const scale = maxSide / longSide;
    raster = boxResize(raster, Math.max(1, Math.round(raster.width * scale)), Math.max(1, Math.round(raster.height * scale)));
  }
  raster = flattenPaper(raster);
  return { raster, mode: detectMode(raster) };
}
