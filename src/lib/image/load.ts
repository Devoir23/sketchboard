import { BoardError, type Raster } from "@/lib/types";

const MAX_SIDE = 1024;

/** Size that fits `max` on the long side, never upscaling. */
export function scaledSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Decodes an image file into a Raster, honouring EXIF orientation. */
export async function loadImageFile(file: Blob): Promise<Raster> {
  if (file.type && !file.type.startsWith("image/")) throw new BoardError("bad-file");
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = document.createElement("canvas");
    // Draw straight to the final size so a 48 MP photo never becomes a full-size pixel buffer.
    const { width, height } = scaledSize(bitmap.width, bitmap.height, MAX_SIDE);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2d context");
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { width: img.width, height: img.height, data: img.data };
  } catch {
    throw new BoardError("bad-file");
  }
}
