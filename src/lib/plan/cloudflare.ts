import { ProviderError } from "@/lib/generate/cloudflare";
import type { PlanRequestBody } from "./prompt";

const MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";
const TIMEOUT_MS = 18_000;

type Env = Record<string, string | undefined>;

/** Anthropic when its key is set (or asked for); Cloudflare's free model when only Cloudflare is configured. */
export function planProvider(env: Env = process.env): "anthropic" | "cloudflare" {
  if (env.PLAN_PROVIDER === "anthropic" || env.PLAN_PROVIDER === "cloudflare") return env.PLAN_PROVIDER;
  if (env.ANTHROPIC_API_KEY) return "anthropic";
  return env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN ? "cloudflare" : "anthropic";
}

const SYSTEM = `You write step-by-step drawing tutorials for beginners. You are shown the finished drawing and the ordered layers it is built from. For each layer write a short title (at most 6 words) and 2 sentences of guidance that name the actual parts of THIS subject to draw at that point (for example "the round head and the oval body"). Plain English. Never give coordinates or numbers for positions. Reply with JSON only, no other text.`;

/** Pulls a JSON object out of a reply that may be wrapped in prose or a code fence. */
function parseReply(reply: unknown): unknown {
  if (typeof reply !== "string") throw new ProviderError("Cloudflare returned no notes");
  const start = reply.indexOf("{"), end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) throw new ProviderError("Cloudflare returned no notes");
  try {
    return JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new ProviderError("Cloudflare returned invalid JSON");
  }
}

/** Free Cloudflare Workers AI: a vision model looks at the picture and writes guidance per layer. */
export async function cloudflareNotes(body: PlanRequestBody, env: Env = process.env, fetchFn: typeof fetch = fetch): Promise<unknown> {
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be set");

  const layerLines = body.layers.map((l, i) => `${i + 1}. "${l.id}" (${l.kind}, covers ${(l.coverage * 100).toFixed(1)}% of the page)`).join("\n");
  const text = `Layers in drawing order:\n${layerLines}\n\nReply as {"notes":[{"id":"<layer id>","title":"...","guidance":"..."}]} with one note per layer, in the same order.`;

  const res = await fetchFn(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: body.image } }] },
      ],
      max_tokens: 1400,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new ProviderError("Cloudflare request failed", res.status);
  const json = (await res.json()) as { result?: { choices?: { message?: { content?: unknown } }[] } };
  return parseReply(json.result?.choices?.[0]?.message?.content);
}
