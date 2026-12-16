import type { Raster } from "@/lib/types";

/** Paints a Raster onto a canvas, resizing the canvas to match. No-op where 2D canvas is unavailable. */
export function drawRaster(canvas: HTMLCanvasElement | null, r: Raster): void {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = r.width;
  canvas.height = r.height;
  ctx.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, r.width, r.height), 0, 0);
}
