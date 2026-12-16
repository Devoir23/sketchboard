import { describe, it, expect } from "vitest";
import { inkMass, judgeCurve, progressCurve } from "@/lib/layers/progress";
import { makeRaster } from "../helpers/raster";

describe("inkMass", () => {
  it("ignores contrast below the visible floor", () => {
    expect(inkMass(makeRaster(10, 10, [252, 252, 252, 255]))).toBe(0);
    expect(inkMass(makeRaster(10, 10, [0, 0, 0, 255]))).toBeGreaterThan(0);
  });
});

describe("progressCurve and judgeCurve", () => {
  it("accepts a steady climb to the full drawing", () => {
    expect(judgeCurve([0.15, 0.4, 0.7, 1]).ok).toBe(true);
  });

  it("flags a first stage that shows too much, a tiny step, a huge jump and an unfinished end", () => {
    const v = judgeCurve([0.5, 0.52, 0.52 + 0.5, 0.9]);
    expect(v.ok).toBe(false);
    expect(v.problems.join(" ")).toMatch(/first stage/);
    expect(v.problems.join(" ")).toMatch(/only 2%/);
    expect(v.problems.join(" ")).toMatch(/one jump/);
    expect(v.problems.join(" ")).toMatch(/last stage/);
  });

  it("measures stages against the final", () => {
    const final = makeRaster(10, 10, [0, 0, 0, 255]);
    const half = makeRaster(10, 10);
    for (let i = 0; i < 50; i++) half.data.set([0, 0, 0, 255], i * 4);
    const curve = progressCurve([half, final], final);
    expect(curve[0]).toBeGreaterThan(0.45);
    expect(curve[0]).toBeLessThan(0.55);
    expect(curve[1]).toBeCloseTo(1);
  });
});
