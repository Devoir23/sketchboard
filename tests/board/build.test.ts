import { describe, it, expect } from "vitest";
import { buildBoard, type PlanFn } from "@/lib/board/build";
import { makeRaster, drawCircle, drawRect, maxChannelDiff } from "../helpers/raster";

function image() {
  const r = makeRaster(200, 200);
  drawCircle(r, 70, 80, 40, [30, 30, 30, 255]);
  drawRect(r, 120, 100, 60, 60, [130, 130, 130, 255]);
  return r;
}

const GENERIC_FIRST_TITLE = "Block in the big shapes";

describe("buildBoard", () => {
  it("uses the plan when valid", async () => {
    const planFn: PlanFn = async (_final, layers) => ({
      stages: layers.map((l, i) => ({ title: `Custom ${i + 1}`, guidance: "g", layerIds: [l.id] })),
    });
    const board = await buildBoard(image(), "upload", planFn);
    expect(board.stages[0].title).toBe("Custom 1");
    expect(board.source).toBe("upload");
  });

  it("applies per-layer notes on top of the default pacing", async () => {
    const planFn: PlanFn = async (_f, layers) => ({ notes: layers.map((l) => ({ id: l.id, title: `Note ${l.id}`, guidance: "Do it." })) });
    const board = await buildBoard(image(), "upload", planFn);
    expect(board.stages[0].title).toMatch(/^Note /);
    expect(board.stages.length).toBeGreaterThanOrEqual(1);
  });

  it("falls back when planFn throws", async () => {
    const board = await buildBoard(image(), "upload", async () => { throw new Error("boom"); });
    expect(board.stages[0].title).toBe(GENERIC_FIRST_TITLE);
  });

  it("falls back when planFn returns an invalid plan", async () => {
    const board = await buildBoard(image(), "upload", async () => ({ nonsense: true }));
    expect(board.stages[0].title).toBe(GENERIC_FIRST_TITLE);
  });

  it("falls back when planFn returns an empty stages array", async () => {
    const board = await buildBoard(image(), "upload", async () => ({ stages: [] }));
    expect(board.stages[0].title).toBe(GENERIC_FIRST_TITLE);
  });

  it("last stage image equals the final image", async () => {
    const board = await buildBoard(image(), "prompt", async () => null, "a circle");
    const last = board.stages[board.stages.length - 1].image;
    expect(maxChannelDiff(last, board.final)).toBeLessThanOrEqual(8);
    expect(board.prompt).toBe("a circle");
  });

  it("rejects a blank image with BoardError blank-image", async () => {
    await expect(buildBoard(makeRaster(200, 200), "upload", async () => null)).rejects.toMatchObject({ code: "blank-image" });
  });
});
