import type { Raster } from "@/lib/types";

export type RGBA = [number, number, number, number];

export function makeRaster(width: number, height: number, fill: RGBA = [255, 255, 255, 255]): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  return { width, height, data };
}

export function setPixel(r: Raster, x: number, y: number, c: RGBA): void {
  r.data.set(c, (y * r.width + x) * 4);
}

export function getPixel(r: Raster, x: number, y: number): RGBA {
  const i = (y * r.width + x) * 4;
  return [r.data[i], r.data[i + 1], r.data[i + 2], r.data[i + 3]];
}

export function drawRect(r: Raster, x: number, y: number, w: number, h: number, c: RGBA): void {
  for (let j = Math.max(0, y); j < Math.min(r.height, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(r.width, x + w); i++) setPixel(r, i, j, c);
}

export function drawCircle(r: Raster, cx: number, cy: number, radius: number, c: RGBA, ring = 0): void {
  for (let j = 0; j < r.height; j++)
    for (let i = 0; i < r.width; i++) {
      const d = Math.hypot(i - cx, j - cy);
      if (ring ? Math.abs(d - radius) <= ring : d <= radius) setPixel(r, i, j, c);
    }
}
