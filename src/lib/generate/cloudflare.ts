import type { ImageProvider } from "./provider";

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const STEPS = 4;
const TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 3_000;

type Env = Record<string, string | undefined>;

/** Carries the HTTP status so the route can log it without ever logging a message that might echo a secret. */
export class ProviderError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

/** Cloudflare Workers AI FLUX.1 schnell. Returns JPEG bytes. */
export function cloudflareProvider(env: Env = process.env, fetchFn: typeof fetch = fetch, retryDelayMs: number = RETRY_DELAY_MS): ImageProvider {
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be set");

  return {
    async generate(prompt: string): Promise<Uint8Array> {
      const call = () =>
        fetchFn(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, steps: STEPS }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      let res = await call();
      if (res.status === 429) {
        // Short burst limit: wait briefly and try once more.
        await new Promise((r) => setTimeout(r, retryDelayMs));
        res = await call();
      }
      if (!res.ok) throw new ProviderError("Cloudflare request failed", res.status);
      const json = (await res.json()) as { result?: { image?: string } };
      const image = json.result?.image;
      if (!image) throw new ProviderError("Cloudflare returned no image", res.status);
      return new Uint8Array(Buffer.from(image, "base64"));
    },
  };
}
