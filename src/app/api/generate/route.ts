import { checkRateLimit, getProvider, rewritePrompt } from "@/lib/generate/provider";
import { safeErrorInfo } from "@/lib/log";
import { clientIp } from "@/lib/rate-limit";

function mimeOf(bytes: Uint8Array): "image/jpeg" | "image/png" {
  return bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : "image/png";
}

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
    const bytes = await getProvider().generate(rewritten);
    return Response.json({ image: `data:${mimeOf(bytes)};base64,${Buffer.from(bytes).toString("base64")}` });
  } catch (e) {
    console.error("[api/generate] provider failed", safeErrorInfo(e));
    return Response.json({ error: "generation failed" }, { status: 502 });
  }
}
