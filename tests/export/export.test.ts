import { describe, it, expect } from "vitest";
import { buildContactSheet, SHEET } from "@/lib/export/sheet";
import { buildPdf, buildPdfDoc } from "@/lib/export/pdf";
import type { Board } from "@/lib/board/build";
import { makeRaster, getPixel } from "../helpers/raster";

function board(n: number, w = 100, h = 100): Board {
  return {
    id: "b", createdAt: 1, source: "upload", final: makeRaster(w, h),
    stages: Array.from({ length: n }, (_, i) => ({ title: `Stage ${i + 1}`, guidance: `Guidance ${i + 1}`, layerIds: [`l${i}`], image: makeRaster(w, h, [200, 200, 200, 255]) })),
  };
}

describe("buildContactSheet", () => {
  it("lays out 6 stages as 3 columns by 2 rows", () => {
    const s = buildContactSheet(board(6));
    const cellH = SHEET.cellWidth + SHEET.labelHeight; // square stages
    expect(s.width).toBe(3 * SHEET.cellWidth + 4 * SHEET.gap);
    expect(s.height).toBe(2 * cellH + 3 * SHEET.gap);
  });

  it("draws the stage image and a step number in each cell", () => {
    const s = buildContactSheet(board(1));
    expect(getPixel(s, SHEET.gap + 10, SHEET.gap + SHEET.labelHeight + 10)).toEqual([200, 200, 200, 255]);
    let dark = 0;
    for (let y = SHEET.gap; y < SHEET.gap + SHEET.labelHeight; y++)
      for (let x = SHEET.gap; x < SHEET.gap + SHEET.cellWidth; x++) if (getPixel(s, x, y)[0] < 100) dark++;
    expect(dark).toBeGreaterThan(0);
  });

  it("does not crash for a one-stage board", () => {
    expect(buildContactSheet(board(1)).width).toBe(3 * SHEET.cellWidth + 4 * SHEET.gap);
  });
});

describe("buildPdf", () => {
  it("has one page per stage", () => {
    expect(buildPdfDoc(board(5)).getNumberOfPages()).toBe(5);
  });

  it("does not crash for a one-stage board and returns a PDF blob", async () => {
    const blob = buildPdf(board(1));
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(100);
  });
});
