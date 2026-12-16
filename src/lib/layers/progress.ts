import type { Raster } from "@/lib/types";

/** Contrast below this many grey levels is invisible, so it does not count as ink. */
export const INK_FLOOR = 4;

const darkness = (r: Uint8ClampedArray, i: number) =>
  Math.max(0, 255 - (r[i] * 0.299 + r[i + 1] * 0.587 + r[i + 2] * 0.114) - INK_FLOOR);

/** Total visible "ink": how far every pixel is from white (beyond the visible floor), summed. */
export function inkMass(r: Raster): number {
  let sum = 0;
  for (let i = 0; i < r.data.length; i += 4) sum += darkness(r.data, i);
  return sum;
}

/** Ink a layer adds, weighted by its opacity. */
export function layerMass(layer: { pixels: Raster }): number {
  let sum = 0;
  const d = layer.pixels.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) sum += (d[i + 3] / 255) * darkness(d, i);
  return sum;
}

/** Share of the final drawing's ink visible in each stage (0..1). Good boards climb steadily to 1. */
export function progressCurve(stages: Raster[], final: Raster): number[] {
  const total = inkMass(final) || 1;
  return stages.map((s) => Math.min(1, inkMass(s) / total));
}

export type CurveVerdict = { ok: boolean; problems: string[] };

/** A board teaches well when it starts light, ends complete, and every step adds a visible, not huge, amount. */
export function judgeCurve(curve: number[]): CurveVerdict {
  const problems: string[] = [];
  const first = curve[0] ?? 0;
  const last = curve[curve.length - 1] ?? 0;
  if (first > 0.35) problems.push(`first stage already shows ${(first * 100).toFixed(0)}% of the ink (max 35%)`);
  if (last < 0.97) problems.push(`last stage shows only ${(last * 100).toFixed(0)}% of the ink (min 97%)`);
  curve.forEach((v, i) => {
    const step = v - (i === 0 ? 0 : curve[i - 1]);
    if (i > 0 && step < 0.08) problems.push(`stage ${i + 1} adds only ${(step * 100).toFixed(0)}% (min 8%)`);
    if (i > 0 && step > 0.45) problems.push(`stage ${i + 1} adds ${(step * 100).toFixed(0)}% in one jump (max 45%)`);
  });
  return { ok: problems.length === 0, problems };
}
