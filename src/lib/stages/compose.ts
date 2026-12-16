import type { Layer, Raster } from "@/lib/types";

/** Draws the named layers, in the order given, over an opaque white page. */
export function composeStage(layers: Layer[], layerIds: string[], size: { width: number; height: number }): Raster {
  const { width, height } = size;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const byId = new Map(layers.map((l) => [l.id, l]));
  for (const id of layerIds) {
    const layer = byId.get(id);
    if (!layer) continue;
    for (let i = 0; i < width * height; i++) {
      const a = layer.pixels.data[i * 4 + 3];
      if (a === 0) continue;
      const k = i * 4, f = a / 255;
      for (let c = 0; c < 3; c++) data[k + c] = Math.round(layer.pixels.data[k + c] * f + data[k + c] * (1 - f));
      data[k + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Cumulative stage images: stage N includes the layers of stages 1..N. */
export function composeStages(layers: Layer[], stages: { layerIds: string[] }[]): Raster[] {
  if (layers.length === 0) return [];
  const size = { width: layers[0].pixels.width, height: layers[0].pixels.height };
  const ids: string[] = [];
  return stages.map((s) => {
    ids.push(...s.layerIds);
    return composeStage(layers, ids, size);
  });
}
