import { readdirSync, readFileSync } from "node:fs";
import { decode } from "jpeg-js";
import type { Raster } from "@/lib/types";

const DIR = "tests/fixtures/samples";

export function loadSamples(): { name: string; raster: Raster }[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith(".jpg"))
    .sort()
    .map((f) => {
      const img = decode(readFileSync(`${DIR}/${f}`), { useTArray: true, formatAsRGBA: true });
      return { name: f.replace(/\.jpg$/, ""), raster: { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) } };
    });
}
