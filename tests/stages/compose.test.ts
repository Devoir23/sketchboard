import { describe, it, expect } from "vitest";
import { composeStage, composeStages } from "@/lib/stages/compose";
import { extractLayers } from "@/lib/layers/extract";
import type { Layer } from "@/lib/types";
import { makeRaster, drawCircle, getPixel, setPixel, maxChannelDiff } from "../helpers/raster";

function solidLayer(id: string, color: [number, number, number], at: [number, number]): Layer {
  const pixels = makeRaster(10, 10, [0, 0, 0, 0]);
  setPixel(pixels, at[0], at[1], [...color, 255]);
  return { id, kind: "detail", pixels };
}

describe("composeStage", () => {
  it("with no ids returns pure white", () => {
    const out = composeStage([solidLayer("a", [0, 0, 0], [1, 1])], [], { width: 10, height: 10 });
    expect(getPixel(out, 1, 1)).toEqual([255, 255, 255, 255]);
  });

  it("later layer overdraws earlier where alpha > 0", () => {
    const a = solidLayer("a", [255, 0, 0], [2, 2]);
    const b = solidLayer("b", [0, 0, 255], [2, 2]);
    const out = composeStage([a, b], ["a", "b"], { width: 10, height: 10 });
    expect(getPixel(out, 2, 2)).toEqual([0, 0, 255, 255]);
    expect(getPixel(out, 3, 3)).toEqual([255, 255, 255, 255]);
  });
});

describe("composeStages", () => {
  it("is cumulative: stage 2 contains stage 1's pixels", () => {
    const a = solidLayer("a", [255, 0, 0], [1, 1]);
    const b = solidLayer("b", [0, 255, 0], [5, 5]);
    const [s1, s2] = composeStages([a, b], [{ layerIds: ["a"] }, { layerIds: ["b"] }]);
    expect(getPixel(s1, 5, 5)).toEqual([255, 255, 255, 255]);
    expect(getPixel(s2, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(getPixel(s2, 5, 5)).toEqual([0, 255, 0, 255]);
  });

  it("last stage of the full layer set equals the final within 8 per channel", async () => {
    const img = makeRaster(200, 200);
    drawCircle(img, 100, 100, 50, [20, 20, 20, 255]);
    const layers = await extractLayers(img, "tonal");
    const stages = composeStages(layers, layers.map((l) => ({ layerIds: [l.id] })));
    expect(stages).toHaveLength(layers.length);
    expect(maxChannelDiff(stages[stages.length - 1], img)).toBeLessThanOrEqual(8);
  });
});
