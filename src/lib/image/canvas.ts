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

/** Encodes a Raster as a JPEG data URL, scaled so its long side is at most `maxSide`. Browser only. */
export function rasterToDataUrl(r: Raster, maxSide: number, quality = 0.8): string {
  const src = document.createElement("canvas");
  drawRaster(src, r);
  const scale = Math.min(1, maxSide / Math.max(r.width, r.height));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(r.width * scale));
  out.height = Math.max(1, Math.round(r.height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", quality);
}
