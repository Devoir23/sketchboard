import { extractLayers } from "@/lib/layers/extract";
import { normalize } from "@/lib/image/normalize";
import { defaultPlan, applyNotes, validatePlan, type Stage } from "@/lib/plan/schema";
import { composeStages } from "@/lib/stages/compose";
import type { Layer, Raster } from "@/lib/types";

export type Board = {
  id: string;
  createdAt: number;
  source: "upload" | "prompt";
  prompt?: string;
  final: Raster;
  stages: (Stage & { image: Raster })[];
};

/** Produces an (untrusted) plan for the given image and layers; may throw or return garbage. */
export type PlanFn = (final: Raster, layers: Layer[]) => Promise<unknown>;

export async function buildBoard(input: Raster, source: Board["source"], planFn: PlanFn, prompt?: string): Promise<Board> {
  const { raster: final, mode } = normalize(input);
  const layers = await extractLayers(final, mode);

  let candidate: unknown = null;
  try {
    candidate = await planFn(final, layers);
  } catch {
    candidate = null;
  }
  let plan = defaultPlan(layers);
  try {
    const checked = validatePlan(candidate, layers);
    if (checked.ok) plan = checked.plan;
    else if (candidate && typeof candidate === "object" && "notes" in candidate) plan = applyNotes(layers, candidate);
  } catch {
    /* any validation failure means the default plan */
  }

  const images = composeStages(layers, plan.stages);
  return {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    source,
    ...(prompt === undefined ? {} : { prompt }),
    final,
    stages: plan.stages.map((s, i) => ({ ...s, image: images[i] })),
  };
}
