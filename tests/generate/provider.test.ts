import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { checkRateLimit, getProvider, rateLimitSize, resetRateLimit, rewritePrompt } from "@/lib/generate/provider";
import { cloudflareProvider } from "@/lib/generate/cloudflare";

describe("rewritePrompt", () => {
  it("wraps the prompt as a clean sketch on white", () => {
    const out = rewritePrompt("  a cat on a wall ");
    expect(out).toContain("a cat on a wall");
    expect(out).toMatch(/pencil sketch/);
    expect(out).toMatch(/white background/);
  });

  it("trims the user text to 300 characters", () => {
    const out = rewritePrompt("x".repeat(500));
    expect(out).toContain("x".repeat(300));
    expect(out).not.toContain("x".repeat(301));
  });

  it("rejects an empty prompt", () => {
    expect(() => rewritePrompt("   ")).toThrow();
  });
});

describe("checkRateLimit", () => {
  beforeEach(resetRateLimit);

  it("allows 10 per hour and blocks the 11th", () => {
    for (let i = 0; i < 10; i++) expect(checkRateLimit("1.1.1.1", 1000)).toBe(true);
    expect(checkRateLimit("1.1.1.1", 1000)).toBe(false);
    expect(checkRateLimit("2.2.2.2", 1000)).toBe(true);
  });

  it("resets after an hour", () => {
    for (let i = 0; i < 10; i++) checkRateLimit("1.1.1.1", 0);
    expect(checkRateLimit("1.1.1.1", 0)).toBe(false);
    expect(checkRateLimit("1.1.1.1", 60 * 60 * 1000 + 1)).toBe(true);
  });
});

describe("rate limit memory", () => {
  beforeEach(resetRateLimit);

  it("drops stale clients so spoofed keys cannot grow memory without bound", () => {
    for (let i = 0; i < 1500; i++) checkRateLimit(`client-${i}`, 0);
    expect(rateLimitSize()).toBe(1500);
    checkRateLimit("fresh", 60 * 60 * 1000 + 1);
    expect(rateLimitSize()).toBeLessThan(10);
  });
});

describe("getProvider", () => {
  it("stub returns PNG bytes", async () => {
    const bytes = await getProvider("stub").generate("anything");
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("throws for an unknown provider", () => {
    expect(() => getProvider("nope")).toThrow();
  });
});

describe("cloudflareProvider", () => {
  const env = { CLOUDFLARE_ACCOUNT_ID: "acct123", CLOUDFLARE_API_TOKEN: "tok-abc" };
  const jpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
  const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("posts the prompt to the FLUX.1 schnell endpoint with a bearer token and returns the decoded image", async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ success: true, result: { image: jpegBase64 } }));
    const bytes = await cloudflareProvider(env, fetchFn).generate("a pencil sketch of a cat");
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acct123/ai/run/@cf/black-forest-labs/flux-1-schnell");
    expect(init.headers.Authorization).toBe("Bearer tok-abc");
    expect(JSON.parse(init.body)).toMatchObject({ prompt: "a pencil sketch of a cat", steps: 4 });
    expect(Array.from(bytes.slice(0, 2))).toEqual([0xff, 0xd8]);
  });

  it("rejects with the HTTP status when Cloudflare refuses (for example a 403 on the free plan)", async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ success: false, errors: [{ code: 5035 }] }, 403));
    await expect(cloudflareProvider(env, fetchFn).generate("x")).rejects.toMatchObject({ status: 403 });
  });

  it("retries once after a 429 burst limit and then succeeds", async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(ok({ success: false }, 429))
      .mockResolvedValueOnce(ok({ success: true, result: { image: jpegBase64 } }));
    const bytes = await cloudflareProvider(env, fetchFn, 0).generate("x");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(bytes.length).toBeGreaterThan(0);
  });

  it("gives up after a second 429", async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ success: false }, 429));
    await expect(cloudflareProvider(env, fetchFn, 0).generate("x")).rejects.toMatchObject({ status: 429 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 403", async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ success: false }, 403));
    await expect(cloudflareProvider(env, fetchFn, 0).generate("x")).rejects.toMatchObject({ status: 403 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("rejects when the response has no image", async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ success: true, result: {} }));
    await expect(cloudflareProvider(env, fetchFn).generate("x")).rejects.toThrow();
  });

  it("throws at creation when the account id or token is missing", () => {
    expect(() => cloudflareProvider({ CLOUDFLARE_ACCOUNT_ID: "a" })).toThrow();
    expect(() => cloudflareProvider({ CLOUDFLARE_API_TOKEN: "t" })).toThrow();
  });
});

describe("getProvider cloudflare", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("builds the Cloudflare provider from the environment", () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
    expect(() => getProvider("cloudflare")).not.toThrow();
  });
});
