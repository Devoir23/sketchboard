import { afterEach, describe, it, expect, vi } from "vitest";
import { fetchPlan } from "@/lib/plan/client";
import type { Layer } from "@/lib/types";
import { makeRaster, setPixel } from "../helpers/raster";

const final = makeRaster(8, 8);
function layer(id: string, kind: Layer["kind"]): Layer {
  const pixels = makeRaster(8, 8, [0, 0, 0, 0]);
  setPixel(pixels, 0, 0, [0, 0, 0, 255]);
  setPixel(pixels, 1, 1, [0, 0, 0, 255]);
  return { id, kind, pixels };
}
const layers = [layer("shapes", "shapes"), layer("outlines", "outlines")];
const encode = () => "data:image/jpeg;base64,ZZZZ";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("fetchPlan", () => {
  it("posts image, layer ids, coverage and previews, and resolves with the JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ stages: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await fetchPlan(final, layers, { encode });
    expect(out).toEqual({ stages: [] });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.layers.map((l: { id: string }) => l.id)).toEqual(["shapes", "outlines"]);
    expect(sent.layers[0].coverage).toBeCloseTo(2 / 64);
    expect(sent.image).toMatch(/^data:image\/jpeg/);
  });

  it("rejects on 502", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 502 })));
    await expect(fetchPlan(final, layers, { encode })).rejects.toThrow();
  });

  it("rejects after 20 s", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted")))));
    const p = fetchPlan(final, layers, { encode });
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(20_000);
    await assertion;
  });
});
