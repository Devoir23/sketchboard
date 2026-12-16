import { rasterToDataUrl } from "@/lib/image/canvas";
import { composeStage } from "@/lib/stages/compose";
import type { Layer, Raster } from "@/lib/types";
import type { PlanRequestBody } from "./prompt";

const TIMEOUT_MS = 20_000;
const IMAGE_SIDE = 512;
const PREVIEW_SIDE = 256;

type Deps = { encode?: (r: Raster, maxSide: number) => string };

/** Asks the server for a stage plan. Rejects on any failure or after 20 s; callers fall back to the default plan. */
export async function fetchPlan(final: Raster, layers: Layer[], deps: Deps = {}): Promise<unknown> {
  const encode = deps.encode ?? rasterToDataUrl;
  const size = { width: final.width, height: final.height };
  const total = final.width * final.height;
  const body: PlanRequestBody = {
    image: encode(final, IMAGE_SIDE),
    layers: layers.map((l, i) => {
      let covered = 0;
      for (let p = 3; p < l.pixels.data.length; p += 4) if (l.pixels.data[p] > 0) covered++;
      return {
        id: l.id,
        kind: l.kind,
        coverage: covered / total,
        preview: encode(composeStage(layers, layers.slice(0, i + 1).map((x) => x.id), size), PREVIEW_SIDE),
      };
    }),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`plan request failed: ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
