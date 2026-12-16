import { createRateLimiter, resetAllLimiters } from "@/lib/rate-limit";
import { cloudflareProvider } from "./cloudflare";
import { stubSketch } from "./stub";

export interface ImageProvider {
  /** Returns PNG or JPEG bytes for the (already rewritten) prompt. */
  generate(prompt: string): Promise<Uint8Array>;
}

const MAX_PROMPT = 300;

export function rewritePrompt(userPrompt: string): string {
  const text = userPrompt.trim().slice(0, MAX_PROMPT);
  if (!text) throw new Error("prompt is empty");
  return `A clean pencil sketch of ${text}, white background, clear contours, single subject.`;
}

export function getProvider(name: string = process.env.IMAGE_PROVIDER ?? "stub"): ImageProvider {
  if (name === "stub") return { generate: async () => stubSketch() };
  if (name === "cloudflare") return cloudflareProvider();
  throw new Error(`Unknown IMAGE_PROVIDER "${name}"`);
}

const generateLimiter = createRateLimiter(10);

/** 10 generations per hour per client. Returns false when the client is over it. */
export function checkRateLimit(ip: string, now?: number): boolean {
  return generateLimiter.check(ip, now);
}

export function rateLimitSize(): number {
  return generateLimiter.size();
}

/** Resets every limiter (generate and plan). For tests. */
export function resetRateLimit(): void {
  resetAllLimiters();
}
