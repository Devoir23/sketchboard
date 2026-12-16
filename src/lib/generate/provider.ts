import { stubSketch } from "./stub";

export interface ImageProvider {
  /** Returns PNG bytes for the (already rewritten) prompt. */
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
  throw new Error(`Unknown IMAGE_PROVIDER "${name}"`);
}

const LIMIT = 10;
const WINDOW_MS = 60 * 60 * 1000;
const hits = new Map<string, number[]>();

/** In-memory limit of 10 generations per hour per client. Returns false when the client is over it. */
export function checkRateLimit(ip: string, now: number = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) { hits.set(ip, recent); return false; }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export function resetRateLimit(): void {
  hits.clear();
}
