import { describe, it, expect } from "vitest";
import { normalize, detectMode, flattenPaper } from "@/lib/image/normalize";
import { BoardError } from "@/lib/types";
import { makeRaster, drawCircle, drawRect, getPixel } from "../helpers/raster";

describe("normalize", () => {
  it("downscales 4000x2000 to 1024x512", () => {
    const { raster } = normalize(makeRaster(4000, 2000));
    expect([raster.width, raster.height]).toEqual([1024, 512]);
  });

  it("does not upscale a 300x200 image", () => {
    const { raster } = normalize(makeRaster(300, 200));
    expect([raster.width, raster.height]).toEqual([300, 200]);
  });

  it("flattens transparent pixels onto white", () => {
    const { raster } = normalize(makeRaster(100, 100, [0, 0, 0, 0]));
    expect(getPixel(raster, 5, 5)).toEqual([255, 255, 255, 255]);
  });

  it("throws BoardError too-small for 40x40", () => {
    expect(() => normalize(makeRaster(40, 40))).toThrow(BoardError);
    try {
      normalize(makeRaster(40, 40));
    } catch (e) {
      expect((e as BoardError).code).toBe("too-small");
    }
  });
});

describe("detectMode", () => {
  it("detects line for black strokes on white", () => {
    const r = makeRaster(200, 200);
    drawCircle(r, 100, 100, 60, [0, 0, 0, 255], 2);
    expect(detectMode(r)).toBe("line");
  });

  it("detects tonal for a grey gradient", () => {
    const r = makeRaster(200, 200);
    for (let y = 0; y < 200; y++) drawRect(r, 0, y, 200, 1, [y + 20, y + 20, y + 20, 255]);
    expect(detectMode(r)).toBe("tonal");
  });

  it("detects colour for a small coloured subject on a white background", () => {
    const r = makeRaster(300, 300);
    drawCircle(r, 150, 150, 40, [210, 40, 40, 255]);
    drawRect(r, 40, 220, 60, 40, [40, 60, 210, 255]);
    expect(detectMode(r)).toBe("colour");
  });

  it("detects tonal for light grey pencil strokes on white", () => {
    const r = makeRaster(300, 300);
    drawCircle(r, 150, 150, 80, [150, 150, 150, 255], 3);
    drawCircle(r, 150, 150, 40, [190, 190, 190, 255], 3);
    expect(detectMode(r)).toBe("tonal");
  });

  it("detects colour for a saturated multi-hue image", () => {
    const r = makeRaster(200, 200);
    drawRect(r, 0, 0, 100, 200, [220, 30, 30, 255]);
    drawRect(r, 100, 0, 50, 200, [30, 200, 40, 255]);
    drawRect(r, 150, 0, 50, 200, [30, 40, 220, 255]);
    expect(detectMode(r)).toBe("colour");
  });
});

describe("flattenPaper", () => {
  function hazyPaper() {
    const r = makeRaster(300, 300);
    for (let y = 0; y < 300; y++)
      for (let x = 0; x < 300; x++) {
        const v = 238 + Math.round((14 * x) / 299); // off-white 238..252 gradient, like generated "paper"
        r.data.set([v, v, v, 255], (y * 300 + x) * 4);
      }
    return r;
  }

  it("turns smooth off-white paper into white", () => {
    const out = flattenPaper(hazyPaper());
    for (const [x, y] of [[5, 5], [150, 150], [290, 290], [20, 280]]) expect(getPixel(out, x, y)[0]).toBeGreaterThanOrEqual(253);
  });

  it("keeps strokes and large dark areas dark", () => {
    const r = hazyPaper();
    drawCircle(r, 150, 150, 60, [30, 30, 30, 255]);
    drawRect(r, 10, 10, 80, 3, [120, 120, 120, 255]);
    const out = flattenPaper(r);
    expect(getPixel(out, 150, 150)[0]).toBeLessThan(40);
    expect(getPixel(out, 50, 11)[0]).toBeLessThan(140);
  });

  it("leaves a pure white page unchanged", () => {
    expect(getPixel(flattenPaper(makeRaster(100, 100)), 50, 50)).toEqual([255, 255, 255, 255]);
  });

  it("leaves a full-bleed mid-grey image (no paper) unchanged", () => {
    expect(getPixel(flattenPaper(makeRaster(100, 100, [120, 120, 120, 255])), 50, 50)).toEqual([120, 120, 120, 255]);
  });
});
