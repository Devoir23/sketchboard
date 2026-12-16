import { z } from "zod";
import { layerMass } from "@/lib/layers/progress";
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

export const PlanSchema = z.object({ stages: z.array(StageSchema).min(1) });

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
  if (layers.some((l) => l.kind === "remainder") && !plan.stages.at(-1)?.layerIds.includes("remainder"))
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

const TITLES: Record<string, string> = {
  shapes: "Block in the big shapes",
  outlines: "Draw the main outlines",
  detail: "Add the details",
  tone: "Build up the shading",
  colour: "Fill in the colour",
  remainder: "Finishing touches",
};

const GUIDANCE: Record<string, string> = {
  shapes: "Lightly mark the largest masses first. Keep your lines loose; these only place the main areas.",
  outlines: "Trace the strongest, longest contours. Work slowly and keep proportions in line with the shapes you blocked in.",
  detail: "Add the smaller lines and features inside the outlines.",
  tone: "Add shading, working from the lightest areas to the darkest.",
  colour: "Fill in the colour areas, working from the largest to the smallest.",
  remainder: "Clean up edges and correct anything that still differs from the final picture.",
};

/** A stage should add at least this share of the drawing's ink to feel like a step. */
const MIN_STEP = 0.08;

function groupMass(group: Layer[], mass: Map<string, number>): number {
  return group.reduce((a, l) => a + (mass.get(l.id) ?? 0), 0);
}

/** Layers in drawing order, folded into groups that each add a visible amount and number at most MAX_STAGES. */
function groupLayers(layers: Layer[]): Layer[][] {
  const mass = new Map(layers.map((l) => [l.id, layerMass(l)]));
  const total = [...mass.values()].reduce((a, b) => a + b, 0);
  const target = Math.min(TARGET_MIN_STAGES, layers.length);
  let groups: Layer[][] = layers.map((l) => [l]);

  if (total > 0) {
    const greedy: Layer[][] = [];
    let cur: Layer[] = [];
    for (const l of layers) {
      cur.push(l);
      if (groupMass(cur, mass) / total >= MIN_STEP) { greedy.push(cur); cur = []; }
    }
    if (cur.length) {
      if (greedy.length && groupMass(cur, mass) / total < MIN_STEP) greedy[greedy.length - 1].push(...cur);
      else greedy.push(cur);
    }
    if (greedy.length >= target) groups = greedy;
  }
  // Too many stages: repeatedly merge the adjacent pair that adds the least.
  while (groups.length > MAX_STAGES) {
    let best = 0, bestMass = Infinity;
    for (let i = 0; i < groups.length - 1; i++) {
      const m = groupMass([...groups[i], ...groups[i + 1]], mass);
      if (m < bestMass) { bestMass = m; best = i; }
    }
    groups.splice(best, 2, [...groups[best], ...groups[best + 1]]);
  }
  return groups;
}

/** Generic plan used whenever the AI plan is unavailable or invalid. Always valid for `layers`. */
export function defaultPlan(layers: Layer[]): Plan {
  const mass = new Map(layers.map((l) => [l.id, layerMass(l)]));
  const perKind = new Map<string, number>();
  const groups = groupLayers(layers);
  groups.forEach((g) => { const k = heaviest(g, mass).kind; perKind.set(k, (perKind.get(k) ?? 0) + 1); });
  const seen = new Map<string, number>();
  return {
    stages: groups.map((g) => {
      const lead = heaviest(g, mass);
      const n = (seen.get(lead.kind) ?? 0) + 1;
      seen.set(lead.kind, n);
      const of = perKind.get(lead.kind) ?? 1;
      const kinds = [lead.kind, ...new Set(g.map((l) => l.kind).filter((k) => k !== lead.kind))];
      return {
        title: of > 1 ? `${TITLES[lead.kind]} (${n} of ${of})` : TITLES[lead.kind],
        guidance: kinds.map((k) => GUIDANCE[k]).join(" "),
        layerIds: g.map((l) => l.id),
      };
    }),
  };
}

function heaviest(group: Layer[], mass: Map<string, number>): Layer {
  return group.reduce((a, b) => ((mass.get(b.id) ?? 0) > (mass.get(a.id) ?? 0) ? b : a));
}

const NoteSchema = z.object({ id: z.string(), title: z.string(), guidance: z.string() });

/**
 * Default pacing (which layers go in which stage) with the text written by a model per layer.
 * A stage takes its text from its heaviest layer's note; layers without a note keep the generic text.
 */
export function applyNotes(layers: Layer[], input: unknown): Plan {
  const base = defaultPlan(layers);
  const parsed = z.object({ notes: z.array(NoteSchema) }).safeParse(input);
  if (!parsed.success) return base;
  const notes = new Map(parsed.data.notes.map((n) => [n.id, n]));
  const mass = new Map(layers.map((l) => [l.id, layerMass(l)]));
  return {
    stages: base.stages.map((st) => {
      const lead = st.layerIds.reduce((a, b) => ((mass.get(b) ?? 0) > (mass.get(a) ?? 0) ? b : a));
      const n = notes.get(lead);
      const title = n?.title.trim().slice(0, 60);
      const guidance = n?.guidance.trim().slice(0, 400);
      return title && guidance ? { ...st, title, guidance } : st;
    }),
  };
}
