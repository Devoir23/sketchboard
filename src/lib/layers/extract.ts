import { BoardError, type Layer, type Mode, type Raster } from "@/lib/types";
import { getCv, type CV } from "./cv";

// Tunable thresholds (see plan Task 3 step 5).
const WHITE_TOLERANCE = 8;
const SHAPES_BLUR_DIVISOR = 20;
const OUTLINE_SIGMA = 2;
const OUTLINE_CANNY: [number, number] = [100, 200];
const OUTLINE_MIN_LENGTH = 0.03;
const DETAIL_SIGMA = 1;
const DETAIL_CANNY: [number, number] = [30, 90];
const DETAIL_MIN_AREA = 4;
const TONE_BANDS: [number, number][] = [[85, 170], [0, 85], [170, 256]];
const MIN_LAYER_SHARE = 0.005;
const COLOUR_K = 6;
const KMEANS_SAMPLES = 20000;

type Mask = Uint8Array;

function odd(n: number): number {
  const k = Math.max(3, Math.round(n));
  return k % 2 === 0 ? k + 1 : k;
}

function toMat(cv: CV, r: Raster) {
  const m = new cv.Mat(r.height, r.width, cv.CV_8UC4);
  m.data.set(r.data);
  return m;
}

function cannyMask(cv: CV, gray: CV, sigma: number, [lo, hi]: [number, number], keep: (w: number, h: number, area: number) => boolean): Mask {
  const blur = new cv.Mat(), edges = new cv.Mat(), labels = new cv.Mat(), stats = new cv.Mat(), cent = new cv.Mat();
  try {
    cv.GaussianBlur(gray, blur, new cv.Size(odd(sigma * 6 + 1), odd(sigma * 6 + 1)), sigma);
    cv.Canny(blur, edges, lo, hi);
    const n = cv.connectedComponentsWithStats(edges, labels, stats, cent, 8, cv.CV_32S);
    const keepLabel = new Uint8Array(n);
    for (let i = 1; i < n; i++) keepLabel[i] = keep(stats.intAt(i, 2), stats.intAt(i, 3), stats.intAt(i, 4)) ? 1 : 0;
    const out = new Uint8Array(gray.rows * gray.cols);
    const lab = labels.data32S as Int32Array;
    for (let p = 0; p < out.length; p++) out[p] = lab[p] > 0 && keepLabel[lab[p]] ? 1 : 0;
    return out;
  } finally {
    [blur, edges, labels, stats, cent].forEach((m) => m.delete());
  }
}

function dilate(cv: CV, mask: Mask, w: number, h: number): Mask {
  const src = new cv.Mat(h, w, cv.CV_8UC1), dst = new cv.Mat(), k = cv.Mat.ones(3, 3, cv.CV_8U);
  try {
    for (let i = 0; i < mask.length; i++) src.data[i] = mask[i] ? 255 : 0;
    cv.dilate(src, dst, k, new cv.Point(-1, -1), 1);
    const out = new Uint8Array(mask.length);
    for (let i = 0; i < out.length; i++) out[i] = dst.data[i] ? 1 : 0;
    return out;
  } finally {
    [src, dst, k].forEach((m) => m.delete());
  }
}

function inkMask(r: Raster): Mask {
  const out = new Uint8Array(r.width * r.height);
  for (let i = 0; i < out.length; i++) {
    const d = 255 - Math.min(r.data[i * 4], r.data[i * 4 + 1], r.data[i * 4 + 2]);
    out[i] = d > WHITE_TOLERANCE ? 1 : 0;
  }
  return out;
}

function copyLayer(id: string, kind: Layer["kind"], mask: Mask, src: Raster, minPixels: number): Layer | null {
  const pixels = new Uint8ClampedArray(src.data.length);
  let n = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    pixels.set(src.data.subarray(i * 4, i * 4 + 3), i * 4);
    pixels[i * 4 + 3] = 255;
    n++;
  }
  return n >= Math.max(1, minPixels) ? { id, kind, pixels: { width: src.width, height: src.height, data: pixels } } : null;
}

function andNot(mask: Mask, ...blockers: Mask[]): Mask {
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < out.length; i++) {
    let ok = mask[i] === 1;
    for (const b of blockers) if (b[i]) ok = false;
    out[i] = ok ? 1 : 0;
  }
  return out;
}

function invert(mask: Mask): Mask {
  return mask.map((v) => (v ? 0 : 1)) as Mask;
}

function markDrawn(drawn: Mask, layer: Layer | null): void {
  if (!layer) return;
  for (let i = 0; i < drawn.length; i++) if (layer.pixels.data[i * 4 + 3] > 0) drawn[i] = 1;
}

function shapesLayer(cv: CV, src: CV, gray: CV, r: Raster, ink: Mask): Layer | null {
  const long = Math.max(r.width, r.height);
  const k = odd(long / SHAPES_BLUR_DIVISOR);
  const blurGray = new cv.Mat(), blurRgba = new cv.Mat(), dark = new cv.Mat();
  try {
    cv.GaussianBlur(gray, blurGray, new cv.Size(k, k), 0);
    cv.GaussianBlur(src, blurRgba, new cv.Size(k, k), 0);
    cv.threshold(blurGray, dark, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
    const mask = new Uint8Array(ink.length);
    for (let i = 0; i < mask.length; i++) mask[i] = dark.data[i] && ink[i] ? 1 : 0;
    const blurred: Raster = { width: r.width, height: r.height, data: new Uint8ClampedArray(blurRgba.data) };
    return copyLayer("shapes", "shapes", mask, blurred, Math.round(mask.length * MIN_LAYER_SHARE));
  } finally {
    [blurGray, blurRgba, dark].forEach((m) => m.delete());
  }
}

function toneLayers(gray: CV, r: Raster, free: Mask): Layer[] {
  const layers: Layer[] = [];
  const min = Math.round(free.length * MIN_LAYER_SHARE);
  TONE_BANDS.forEach(([lo, hi]) => {
    const mask = new Uint8Array(free.length);
    for (let i = 0; i < mask.length; i++) mask[i] = free[i] && gray.data[i] >= lo && gray.data[i] < hi ? 1 : 0;
    const l = copyLayer(`tone-${layers.length + 1}`, "tone", mask, r, min);
    if (l) {
      layers.push(l);
      for (let i = 0; i < free.length; i++) if (mask[i]) free[i] = 0;
    }
  });
  return layers;
}

function colourLayers(cv: CV, src: CV, r: Raster, free: Mask): Layer[] {
  const idx: number[] = [];
  for (let i = 0; i < free.length; i++) if (free[i]) idx.push(i);
  if (idx.length === 0) return [];
  const rgb = new cv.Mat(), lab = new cv.Mat();
  try {
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);
    const L = lab.data as Uint8Array;
    const step = Math.max(1, Math.floor(idx.length / KMEANS_SAMPLES));
    const sampleIdx = idx.filter((_, j) => j % step === 0);
    const k = Math.min(COLOUR_K, sampleIdx.length);
    const arr = new Float32Array(sampleIdx.length * 3);
    sampleIdx.forEach((p, j) => { arr[j * 3] = L[p * 3]; arr[j * 3 + 1] = L[p * 3 + 1]; arr[j * 3 + 2] = L[p * 3 + 2]; });
    const samples = cv.matFromArray(sampleIdx.length, 3, cv.CV_32F, arr);
    const labels = new cv.Mat(), centers = new cv.Mat();
    const crit = new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 20, 1);
    cv.kmeans(samples, k, labels, crit, 3, cv.KMEANS_PP_CENTERS, centers);
    const c = centers.data32F as Float32Array;
    const masks = Array.from({ length: k }, () => new Uint8Array(free.length));
    const areas = new Array<number>(k).fill(0);
    for (const p of idx) {
      let best = 0, bd = Infinity;
      for (let q = 0; q < k; q++) {
        const d = (L[p * 3] - c[q * 3]) ** 2 + (L[p * 3 + 1] - c[q * 3 + 1]) ** 2 + (L[p * 3 + 2] - c[q * 3 + 2]) ** 2;
        if (d < bd) { bd = d; best = q; }
      }
      masks[best][p] = 1;
      areas[best]++;
    }
    [samples, labels, centers].forEach((m) => m.delete());
    const min = Math.round(free.length * MIN_LAYER_SHARE);
    const order = areas.map((a, q) => [a, q]).sort((x, y) => y[0] - x[0]).map(([, q]) => q);
    const out: Layer[] = [];
    for (const q of order) {
      const l = copyLayer(`colour-${out.length + 1}`, "colour", masks[q], r, min);
      if (l) out.push(l);
    }
    return out;
  } finally {
    [rgb, lab].forEach((m) => m.delete());
  }
}

function remainderLayer(layers: Layer[], r: Raster): Layer | null {
  const n = r.width * r.height;
  const comp = new Uint8ClampedArray(r.data.length).fill(255);
  for (const l of layers)
    for (let i = 0; i < n; i++)
      if (l.pixels.data[i * 4 + 3] > 0) comp.set(l.pixels.data.subarray(i * 4, i * 4 + 4), i * 4);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++)
      if (Math.abs(comp[i * 4 + c] - r.data[i * 4 + c]) > WHITE_TOLERANCE) mask[i] = 1;
  return copyLayer("remainder", "remainder", mask, r, 1);
}

/** Coarse-to-fine drawing layers for `r`, ending in a `remainder` layer when needed. */
export async function extractLayers(r: Raster, mode: Mode): Promise<Layer[]> {
  const cv = await getCv();
  const src = toMat(cv, r), gray = new cv.Mat();
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    const long = Math.max(r.width, r.height);
    const ink = inkMask(r);

    const shapes = shapesLayer(cv, src, gray, r, ink);

    const drawn = new Uint8Array(ink.length);
    const outlineEdges = cannyMask(cv, gray, OUTLINE_SIGMA, OUTLINE_CANNY, (w, h) => Math.max(w, h) >= long * OUTLINE_MIN_LENGTH);
    const outlines = copyLayer("outlines", "outlines", andNot(dilate(cv, outlineEdges, r.width, r.height), invert(ink)), r, 1);
    markDrawn(drawn, outlines);

    const detailEdges = cannyMask(cv, gray, DETAIL_SIGMA, DETAIL_CANNY, (_w, _h, area) => area >= DETAIL_MIN_AREA);
    const detail = copyLayer("detail", "detail", andNot(dilate(cv, detailEdges, r.width, r.height), drawn, invert(ink)), r, 1);
    markDrawn(drawn, detail);

    // Without any edge layer the image has no structure to teach (flat, solid or near-uniform).
    if (!outlines && !detail) throw new BoardError("blank-image");

    const layers = [shapes, outlines, detail].filter((l): l is Layer => l !== null);
    const free = andNot(ink, drawn);
    if (mode === "tonal") layers.push(...toneLayers(gray, r, free));
    if (mode === "colour") layers.push(...colourLayers(cv, src, r, free));

    const rem = remainderLayer(layers, r);
    if (rem) layers.push(rem);
    return layers;
  } finally {
    src.delete();
    gray.delete();
  }
}
