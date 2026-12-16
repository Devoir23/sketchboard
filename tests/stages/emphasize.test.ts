import { describe, it, expect } from "vitest";
import { emphasizeNew } from "@/lib/stages/emphasize";
import { makeRaster, setPixel, getPixel } from "../helpers/raster";

describe("emphasizeNew", () => {
  it("keeps new pixels at full strength and fades pixels already in the previous stage", () => {
    const prev = makeRaster(4, 4);
    setPixel(prev, 0, 0, [0, 0, 0, 255]);
    const cur = makeRaster(4, 4);
    setPixel(cur, 0, 0, [0, 0, 0, 255]);
    setPixel(cur, 1, 1, [0, 0, 0, 255]);
    const out = emphasizeNew(cur, prev);
    expect(getPixel(out, 1, 1)).toEqual([0, 0, 0, 255]);
    const old = getPixel(out, 0, 0);
    expect(old[0]).toBeGreaterThan(100);
    expect(old[0]).toBeLessThan(255);
  });

  it("returns the stage unchanged when there is no previous stage", () => {
    const cur = makeRaster(4, 4);
    setPixel(cur, 2, 2, [10, 20, 30, 255]);
    expect(getPixel(emphasizeNew(cur, undefined), 2, 2)).toEqual([10, 20, 30, 255]);
  });
});
