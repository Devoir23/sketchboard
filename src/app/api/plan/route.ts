import { safeErrorInfo } from "@/lib/log";
import { getClient } from "@/lib/plan/anthropic";
import { cloudflareNotes, planProvider } from "@/lib/plan/cloudflare";
import { buildPlanRequest, PlanRequestSchema } from "@/lib/plan/prompt";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 3_000_000;
const planLimiter = createRateLimiter(30);

export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return Response.json({ error: "request too large" }, { status: 413 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = PlanRequestSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid request" }, { status: 400 });

  if (!planLimiter.check(clientIp(request))) return Response.json({ error: "rate limited" }, { status: 429 });

  try {
    if (planProvider() === "cloudflare") return Response.json(await cloudflareNotes(parsed.data));
    const message = await getClient().messages.create(buildPlanRequest(parsed.data), { signal: request.signal });
    const call = message.content.find((b) => b.type === "tool_use" && b.name === "submit_plan");
    if (!call || call.type !== "tool_use") return Response.json({ error: "no plan returned" }, { status: 502 });
    return Response.json(call.input);
  } catch (e) {
    console.error("[api/plan] upstream failed", safeErrorInfo(e));
    return Response.json({ error: "plan service failed" }, { status: 502 });
  }
}
