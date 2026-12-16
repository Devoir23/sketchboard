import { z } from "zod";
import type { Layer } from "@/lib/types";

const unit = z.number().min(0).max(1);

const ShapeSchema = z.object({
  type: z.enum(["ellipse", "line", "rect"]),
  x1: unit, y1: unit, x2: unit, y2: unit,
});

const StageSchema = z.object({
  title: z.string().min(1).max(60),
  guidance: z.string().min(1).max(400),
  layerIds: z.array(z.string()).min(1),
  focus: z.object({ x: unit, y: unit, w: unit, h: unit }).optional(),
  shapes: z.array(ShapeSchema).max(8).optional(),
});

export const PlanSchema = z.object({ stages: z.array(StageSchema) });

export type Shape = z.infer<typeof ShapeSchema>;
export type Stage = z.infer<typeof StageSchema>;
export type Plan = z.infer<typeof PlanSchema>;

const MAX_STAGES = 8;
const TARGET_MIN_STAGES = 4;

export type ValidationResult = { ok: true; plan: Plan } | { ok: false; reasons: string[] };

export function validatePlan(input: unknown, layers: Layer[]): ValidationResult {
  const parsed = PlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reasons: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  const plan = parsed.data;
  const reasons: string[] = [];
  const min = Math.min(TARGET_MIN_STAGES, layers.length);
  if (plan.stages.length < min || plan.stages.length > MAX_STAGES)
    reasons.push(`stage count ${plan.stages.length} outside ${min}..${MAX_STAGES}`);

  const order = new Map(layers.map((l, i) => [l.id, i]));
  const seen = new Set<string>();
  let last = -1;
  for (const id of plan.stages.flatMap((s) => s.layerIds)) {
    const pos = order.get(id);
    if (pos === undefined) { reasons.push(`unknown layer id "${id}"`); continue; }
    if (seen.has(id)) reasons.push(`layer "${id}" used more than once`);
    if (pos < last) reasons.push(`layer "${id}" is out of drawing order`);
    seen.add(id);
    last = Math.max(last, pos);
  }
  for (const l of layers) if (!seen.has(l.id)) reasons.push(`layer "${l.id}" is not used`);
  if (layers.some((l) => l.kind === "remainder") && !plan.stages[plan.stages.length - 1].layerIds.includes("remainder"))
    reasons.push("remainder layer must be in the last stage");
  return reasons.length ? { ok: false, reasons } : { ok: true, plan };
}

const GROUPS: { title: string; guidance: string; match: (l: Layer) => boolean }[] = [
  { title: "Block in the big shapes", guidance: "Lightly mark the largest masses first. Keep your lines loose; these only place the main areas.", match: (l) => l.kind === "shapes" },
  { title: "Draw the main outlines", guidance: "Trace the strongest, longest contours. Work slowly and keep proportions in line with the shapes you blocked in.", match: (l) => l.kind === "outlines" },
  { title: "Add the details", guidance: "Add the smaller lines and features inside the outlines.", match: (l) => l.kind === "detail" },
  { title: "Build up tone and colour", guidance: "Fill in the shading or colour areas, working from the largest areas to the smallest.", match: (l) => l.kind === "tone" || l.kind === "colour" },
  { title: "Finishing touches", guidance: "Clean up edges and correct anything that still differs from the final picture.", match: (l) => l.kind === "remainder" },
];

/** Generic plan used whenever the AI plan is unavailable or invalid. Always valid for `layers`. */
export function defaultPlan(layers: Layer[]): Plan {
  let stages: Stage[] = [];
  for (const g of GROUPS) {
    const ids = layers.filter(g.match).map((l) => l.id);
    if (ids.length) stages.push({ title: g.title, guidance: g.guidance, layerIds: ids });
  }
  const target = Math.min(TARGET_MIN_STAGES, layers.length);
  if (stages.length < target) {
    stages = stages.flatMap((s) =>
      s.layerIds.length > 1 ? s.layerIds.map((id, i) => ({ ...s, title: `${s.title} (${i + 1})`, layerIds: [id] })) : [s],
    );
  }
  return { stages: stages.slice(0, MAX_STAGES) };
}
