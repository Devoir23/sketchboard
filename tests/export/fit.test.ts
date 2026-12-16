import { describe, it, expect } from "vitest";
import { fitImage } from "@/lib/export/pdf";

describe("fitImage", () => {
  it("keeps a portrait image's aspect ratio when its height is capped", () => {
    const f = fitImage(768, 1024, 180, 170);
    expect(f.h).toBeCloseTo(170);
    expect(f.w / f.h).toBeCloseTo(768 / 1024);
  });

  it("uses the full width for a landscape image", () => {
    const f = fitImage(1024, 768, 180, 170);
    expect(f.w).toBeCloseTo(180);
    expect(f.h).toBeCloseTo(135);
  });
});
