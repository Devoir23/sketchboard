import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { PlanSchema } from "./schema";

export const PLAN_MODEL = "claude-sonnet-5-5";

export const PlanRequestSchema = z.object({
  image: z.string().startsWith("data:image/").max(500_000),
  layers: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        kind: z.enum(["shapes", "outlines", "detail", "tone", "colour", "remainder"]),
        coverage: z.number().min(0).max(1),
        preview: z.string().startsWith("data:image/").max(250_000),
      }),
    )
    .min(1)
    .max(12),
});
export type PlanRequestBody = z.infer<typeof PlanRequestSchema>;

const SYSTEM = `You write step-by-step drawing tutorials. You are given a finished picture and the ordered drawing layers that have already been extracted from it. Group the layers into stages and write guidance for each stage.
Rules:
- Produce 4 to 8 stages (fewer only if there are fewer layers than that).
- Use every layer id exactly once, in the order listed. Never invent ids.
- Guidance must name concrete shapes, positions and proportions that appear in THIS picture (for example "a tilted oval for the head, about a third of the page height"). No generic advice.
- Keep each title under 60 characters and each guidance under 400 characters.
- Use construction shapes (ellipse, line, rect with coordinates normalised 0 to 1) only on the first two stages, and an optional focus box (x, y, w, h in 0 to 1) to point at where to work.
Call submit_plan with the result.`;

function imageBlock(dataUrl: string): Anthropic.ImageBlockParam {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) throw new Error("image must be a base64 data URL");
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/jpeg", data: m[2] } };
}

export function buildPlanRequest(body: PlanRequestBody): Anthropic.MessageCreateParamsNonStreaming {
  const schema = z.toJSONSchema(PlanSchema) as Record<string, unknown>;
  delete schema.$schema;
  const content: Anthropic.ContentBlockParam[] = [
    { type: "text", text: "This is the finished picture:" },
    imageBlock(body.image),
  ];
  body.layers.forEach((l, i) => {
    content.push({ type: "text", text: `Layer ${i + 1}: id "${l.id}" (${l.kind}, covers ${(l.coverage * 100).toFixed(1)}% of the page). Drawing so far after this layer:` });
    content.push(imageBlock(l.preview));
  });
  return {
    model: PLAN_MODEL,
    max_tokens: 2500,
    system: SYSTEM,
    tools: [{ name: "submit_plan", description: "Submit the stage plan.", input_schema: schema as Anthropic.Tool.InputSchema }],
    tool_choice: { type: "tool", name: "submit_plan" },
    messages: [{ role: "user", content }],
  };
}
