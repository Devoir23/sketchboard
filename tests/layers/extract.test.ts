import { describe, it, expect } from "vitest";
import { extractLayers } from "@/lib/layers/extract";
import { BoardError, type Layer, type Raster } from "@/lib/types";
import { makeRaster, drawCircle, drawRect, getPixel, compositeOverWhite, maxChannelDiff, alphaCount } from "../helpers/raster";
import { inkMass, layerMass } from "@/lib/layers/progress";

function tonalImage(): Raster {
  const r = makeRaster(300, 300);
  drawCircle(r, 100, 110, 60, [30, 30, 30, 255]);
  drawRect(r, 170, 150, 100, 90, [130, 130, 130, 255]);
  drawCircle(r, 220, 70, 25, [200, 200, 200, 255]);
  return r;
}

function colourImage(): Raster {
  const r = makeRaster(300, 300);
  drawCircle(r, 100, 110, 60, [200, 40, 40, 255]);
  drawRect(r, 170, 150, 100, 90, [40, 160, 60, 255]);
  drawCircle(r, 220, 70, 25, [40, 60, 200, 255]);
  return r;
}

function lineImage(): Raster {
  const r = makeRaster(300, 300);
  drawCircle(r, 100, 110, 60, [0, 0, 0, 255], 2);
  drawRect(r, 170, 150, 100, 3, [0, 0, 0, 255]);
  drawRect(r, 170, 237, 100, 3, [0, 0, 0, 255]);
  drawRect(r, 170, 150, 3, 90, [0, 0, 0, 255]);
  drawRect(r, 267, 150, 3, 90, [0, 0, 0, 255]);
  return r;
}

const byKind = (ls: Layer[], k: string) => ls.filter((l) => l.kind === k);

describe("extractLayers", () => {
  it("shapes layer is a blurred copy inside the ink, nothing on the white background", async () => {
    const r = tonalImage();
    const shapes = (await extractLayers(r, "tonal")).find((l) => l.id === "shapes")!;
    expect(shapes).toBeDefined();
    expect(getPixel(shapes.pixels, 100, 110)[3]).toBeGreaterThan(0);
    expect(getPixel(shapes.pixels, 5, 5)[3]).toBe(0);
  });

  it("every non-shapes layer copies the final image's pixels", async () => {
    for (const [img, mode] of [[tonalImage(), "tonal"], [colourImage(), "colour"], [lineImage(), "line"]] as const) {
      const layers = await extractLayers(img, mode);
      for (const l of layers.filter((x) => x.kind !== "shapes")) {
        for (let i = 0; i < img.width * img.height; i++) {
          if (l.pixels.data[i * 4 + 3] === 0) continue;
          expect(Array.from(l.pixels.data.subarray(i * 4, i * 4 + 3))).toEqual(Array.from(img.data.subarray(i * 4, i * 4 + 3)));
        }
      }
    }
  });

  it("detail does not overlap outlines", async () => {
    const layers = await extractLayers(tonalImage(), "tonal");
    const o = layers.find((l) => l.id === "outlines")!;
    const d = layers.find((l) => l.id === "detail");
    if (!d) return;
    for (let i = 0; i < 300 * 300; i++) expect(o.pixels.data[i * 4 + 3] > 0 && d.pixels.data[i * 4 + 3] > 0).toBe(false);
  });

  it("line mode returns no tone or colour layers", async () => {
    const layers = await extractLayers(lineImage(), "line");
    expect(byKind(layers, "tone")).toHaveLength(0);
    expect(byKind(layers, "colour")).toHaveLength(0);
  });

  it("colour mode returns up to 6 colour layers sorted by area", async () => {
    const layers = await extractLayers(colourImage(), "colour");
    const colours = byKind(layers, "colour");
    expect(colours.length).toBeGreaterThan(0);
    expect(colours.length).toBeLessThanOrEqual(6);
    const areas = colours.map(alphaCount);
    expect(areas).toEqual([...areas].sort((a, b) => b - a));
  });

  it("composite of all layers over white equals the input within 8 per channel", async () => {
    for (const [img, mode] of [[tonalImage(), "tonal"], [colourImage(), "colour"], [lineImage(), "line"]] as const) {
      const layers = await extractLayers(img, mode);
      expect(maxChannelDiff(compositeOverWhite(layers, 300, 300), img)).toBeLessThanOrEqual(8);
    }
  });

  it("drops empty layers and puts remainder last when present", async () => {
    const layers = await extractLayers(tonalImage(), "tonal");
    for (const l of layers) expect(alphaCount(l)).toBeGreaterThan(0);
    const idx = layers.findIndex((l) => l.kind === "remainder");
    if (idx >= 0) expect(idx).toBe(layers.length - 1);
  });

  it("all-white image throws BoardError blank-image", async () => {
    await expect(extractLayers(makeRaster(200, 200), "line")).rejects.toMatchObject({ code: "blank-image" });
    await expect(extractLayers(makeRaster(200, 200), "line")).rejects.toBeInstanceOf(BoardError);
  });

  it("one flat colour throws BoardError blank-image", async () => {
    await expect(extractLayers(makeRaster(200, 200, [90, 120, 200, 255]), "colour")).rejects.toMatchObject({ code: "blank-image" });
  });

  it("an all-black image throws BoardError blank-image", async () => {
    await expect(extractLayers(makeRaster(200, 200, [0, 0, 0, 255]), "tonal")).rejects.toMatchObject({ code: "blank-image" });
  });

  it("a near-uniform noisy image (blank paper) throws BoardError blank-image", async () => {
    const r = makeRaster(200, 200, [200, 200, 200, 255]);
    let seed = 7;
    for (let i = 0; i < 200 * 200; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const v = 196 + (seed % 9);
      r.data.set([v, v, v, 255], i * 4);
    }
    await expect(extractLayers(r, "tonal")).rejects.toMatchObject({ code: "blank-image" });
  });

  it("keeps the faint block-in layer to a small share of the final ink, even for a big dark painting", async () => {
    const r = makeRaster(300, 300);
    drawRect(r, 10, 10, 280, 280, [40, 40, 40, 255]);
    drawCircle(r, 150, 150, 70, [200, 60, 60, 255]);
    drawRect(r, 60, 60, 40, 3, [255, 255, 255, 255]);
    const layers = await extractLayers(r, "colour");
    const shapes = layers.find((l) => l.id === "shapes")!;
    expect(shapes).toBeDefined();
    expect(layerMass(shapes) / inkMass(r)).toBeLessThanOrEqual(0.25);
  });
});
