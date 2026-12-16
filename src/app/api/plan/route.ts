import { getClient } from "@/lib/plan/anthropic";
import { buildPlanRequest, PlanRequestSchema } from "@/lib/plan/prompt";

export async function POST(request: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = PlanRequestSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid request" }, { status: 400 });

  try {
    const message = await getClient().messages.create(buildPlanRequest(parsed.data));
    const call = message.content.find((b) => b.type === "tool_use" && b.name === "submit_plan");
    if (!call || call.type !== "tool_use") return Response.json({ error: "no plan returned" }, { status: 502 });
    return Response.json(call.input);
  } catch {
    return Response.json({ error: "plan service failed" }, { status: 502 });
  }
}
