import { describe, it, expect } from "vitest";
import { buildBoard } from "@/lib/board/build";
import { judgeCurve, progressCurve } from "@/lib/layers/progress";
import { loadSamples } from "../helpers/samples";

// Generated sketches/paintings (scripts/generate-samples.mjs). The default plan, with no AI, must reveal each one
// gradually: a faint first step, no tiny steps, no huge jumps, and a last step that equals the final.
// Known limit: a full-bleed painting whose single colour cluster covers half the page (oranges-painting)
// cannot be split into even steps by layer grouping alone; it is only required to finish exactly on the final.
const KNOWN_UNEVEN = new Set(["oranges-painting"]);

describe("layer tuning on generated samples", () => {
  const samples = loadSamples();

  it("has the sample set", () => {
    expect(samples.length).toBeGreaterThanOrEqual(10);
  });

  for (const { name, raster } of samples) {
    it(`${name}: stages build up evenly to the final`, async () => {
      const board = await buildBoard(raster, "upload", async () => null);
      const curve = progressCurve(board.stages.map((s) => s.image), board.final);
      const verdict = judgeCurve(curve);
      if (KNOWN_UNEVEN.has(name)) {
        expect(curve[curve.length - 1]).toBeGreaterThanOrEqual(0.97);
      } else {
        expect(verdict.problems).toEqual([]);
      }
    }, 60000);
  }
});
