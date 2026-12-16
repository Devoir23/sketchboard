// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { loadImageFile, scaledSize } from "@/lib/image/load";

describe("loadImageFile", () => {
  it("rejects a text file with bad-file", async () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(loadImageFile(file)).rejects.toMatchObject({ code: "bad-file" });
  });

  it("rejects undecodable bytes labelled as an image with bad-file", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "x.png", { type: "image/png" });
    await expect(loadImageFile(file)).rejects.toMatchObject({ code: "bad-file" });
  });
});

describe("scaledSize", () => {
  it("shrinks a 6000x4000 photo so the long side is 1024", () => {
    expect(scaledSize(6000, 4000, 1024)).toEqual({ width: 1024, height: 683 });
  });

  it("leaves an 800x600 image alone", () => {
    expect(scaledSize(800, 600, 1024)).toEqual({ width: 800, height: 600 });
  });
});
