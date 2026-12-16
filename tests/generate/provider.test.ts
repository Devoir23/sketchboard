import { beforeEach, describe, it, expect } from "vitest";
import { checkRateLimit, getProvider, rateLimitSize, resetRateLimit, rewritePrompt } from "@/lib/generate/provider";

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
