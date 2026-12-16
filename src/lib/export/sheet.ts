import type { Board } from "@/lib/board/build";
import type { Raster } from "@/lib/types";

export const SHEET = { columns: 3, cellWidth: 320, labelHeight: 28, gap: 16 } as const;

// 3x5 pixel digits, one string of 15 chars per digit, row by row.
const DIGITS: Record<string, string> = {
  "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
  "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001",
  "8": "111101111101111", "9": "111101111001111",
};
const DIGIT_SCALE = 3;

function fill(r: Raster, x0: number, y0: number, w: number, h: number, v: number): void {
  for (let y = y0; y < Math.min(r.height, y0 + h); y++)
    for (let x = x0; x < Math.min(r.width, x0 + w); x++) r.data.set([v, v, v, 255], (y * r.width + x) * 4);
}

function drawNumber(r: Raster, n: number, x0: number, y0: number): void {
  [...String(n)].forEach((d, k) => {
    const glyph = DIGITS[d];
    for (let i = 0; i < 15; i++)
      if (glyph[i] === "1") fill(r, x0 + (k * 4 + (i % 3)) * DIGIT_SCALE, y0 + Math.floor(i / 3) * DIGIT_SCALE, DIGIT_SCALE, DIGIT_SCALE, 20);
  });
}

function blit(dst: Raster, src: Raster, x0: number, y0: number, w: number, h: number): void {
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / w));
      dst.data.set(src.data.subarray((sy * src.width + sx) * 4, (sy * src.width + sx) * 4 + 4), ((y0 + y) * dst.width + x0 + x) * 4);
    }
  }
}

/** A grid of all stage images (3 columns), each under a step-number label. */
export function buildContactSheet(board: Board): Raster {
  const { columns, cellWidth, labelHeight, gap } = SHEET;
  const first = board.stages[0].image;
  const imageHeight = Math.round((cellWidth * first.height) / first.width);
  const cellHeight = imageHeight + labelHeight;
  const rows = Math.ceil(board.stages.length / columns);
  const width = columns * cellWidth + (columns + 1) * gap;
  const height = rows * cellHeight + (rows + 1) * gap;
  const sheet: Raster = { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
  board.stages.forEach((s, i) => {
    const x0 = gap + (i % columns) * (cellWidth + gap);
    const y0 = gap + Math.floor(i / columns) * (cellHeight + gap);
    drawNumber(sheet, i + 1, x0 + 6, y0 + 6);
    blit(sheet, s.image, x0, y0 + labelHeight, cellWidth, imageHeight);
  });
  return sheet;
}
