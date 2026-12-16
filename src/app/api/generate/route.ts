import { checkRateLimit, getProvider, rewritePrompt } from "@/lib/generate/provider";
import { safeErrorInfo } from "@/lib/log";
import { clientIp } from "@/lib/rate-limit";

export async function POST(request: Request): Promise<Response> {
  let prompt = "";
  try {
    const body = (await request.json()) as { prompt?: unknown };
    prompt = typeof body.prompt === "string" ? body.prompt : "";
  } catch {
    /* falls through to the empty-prompt check */
  }
  let rewritten: string;
  try {
    rewritten = rewritePrompt(prompt);
  } catch {
    return Response.json({ error: "prompt is required" }, { status: 400 });
  }

  if (!checkRateLimit(clientIp(request))) return Response.json({ error: "rate limited" }, { status: 429 });

  try {
    const png = await getProvider().generate(rewritten);
    return Response.json({ image: `data:image/png;base64,${Buffer.from(png).toString("base64")}` });
  } catch (e) {
    console.error("[api/generate] provider failed", safeErrorInfo(e));
    return Response.json({ error: "generation failed" }, { status: 502 });
  }
}
