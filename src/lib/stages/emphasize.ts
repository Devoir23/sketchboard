import type { Raster } from "@/lib/types";

const GHOST = 0.6; // share of white mixed into pixels that already existed
const SAME = 8;

/** Fades everything that was already in `previous`, leaving the newly added pixels at full strength. */
export function emphasizeNew(stage: Raster, previous: Raster | undefined): Raster {
  if (!previous) return stage;
  const data = new Uint8ClampedArray(stage.data);
  for (let i = 0; i < data.length; i += 4) {
    let same = true;
    for (let c = 0; c < 3; c++) if (Math.abs(stage.data[i + c] - previous.data[i + c]) > SAME) same = false;
    if (!same) continue;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(stage.data[i + c] * (1 - GHOST) + 255 * GHOST);
  }
  return { width: stage.width, height: stage.height, data };
}
