import { BoardError, type Raster } from "@/lib/types";

/** Decodes an image file into a Raster, honouring EXIF orientation. */
export async function loadImageFile(file: Blob): Promise<Raster> {
  if (file.type && !file.type.startsWith("image/")) throw new BoardError("bad-file");
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2d context");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { width: img.width, height: img.height, data: img.data };
  } catch {
    throw new BoardError("bad-file");
  }
}
