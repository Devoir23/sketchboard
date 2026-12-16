import Anthropic from "@anthropic-ai/sdk";

/** Server-side client; the key never reaches the browser. */
export function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  // 20 s matches the client's abort; no retries so a request nobody waits for is not billed again.
  return new Anthropic({ apiKey, timeout: 20_000, maxRetries: 0 });
}
