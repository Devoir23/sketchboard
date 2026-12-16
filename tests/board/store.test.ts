import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { saveBoard, loadBoard, listBoards } from "@/lib/board/store";
import type { Board } from "@/lib/board/build";
import { makeRaster } from "../helpers/raster";

function board(id: string, createdAt: number): Board {
  return {
    id, createdAt, source: "upload", final: makeRaster(4, 4, [10, 20, 30, 255]),
    stages: [{ title: "t", guidance: "g", layerIds: ["shapes"], image: makeRaster(4, 4) }],
  };
}

describe("board store", () => {
  it("save then load returns an equal board", async () => {
    const b = board("a", 1);
    await saveBoard(b);
    const loaded = await loadBoard("a");
    expect(loaded).toEqual(b);
  });

  it("loadBoard of unknown id returns undefined", async () => {
    expect(await loadBoard("missing")).toBeUndefined();
  });

  it("listBoards returns summaries, newest first", async () => {
    await saveBoard(board("old", 10));
    await saveBoard(board("new", 20));
    const list = await listBoards();
    const ids = list.map((b) => b.id);
    expect(ids.indexOf("new")).toBeLessThan(ids.indexOf("old"));
    expect(list[0]).toEqual({ id: expect.any(String), createdAt: expect.any(Number), source: "upload" });
  });
});
