import { afterEach, describe, it, expect, vi } from "vitest";
import { getClient } from "@/lib/plan/anthropic";

afterEach(() => vi.unstubAllEnvs());

describe("getClient", () => {
  it("uses a 20 s timeout and no retries so a gave-up request is not billed repeatedly", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const client = getClient();
    expect(client.timeout).toBe(20_000);
    expect(client.maxRetries).toBe(0);
  });

  it("throws when the key is missing", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => getClient()).toThrow();
  });
});
