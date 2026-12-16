import { beforeEach, describe, it, expect, vi } from "vitest";

const generate = vi.fn();
vi.mock("@/lib/generate/provider", async (orig) => ({ ...(await orig<typeof import("@/lib/generate/provider")>()), getProvider: () => ({ generate }) }));

import { POST } from "@/app/api/generate/route";
import { resetRateLimit } from "@/lib/generate/provider";

const req = (body: unknown, ip = "9.9.9.9") =>
  new Request("http://x/api/generate", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) });

beforeEach(() => { resetRateLimit(); generate.mockReset(); });

describe("POST /api/generate", () => {
  it("returns 200 with a PNG data URL", async () => {
    generate.mockResolvedValueOnce(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    const res = await POST(req({ prompt: "a cat" }));
    expect(res.status).toBe(200);
    expect((await res.json()).image).toMatch(/^data:image\/png;base64,/);
  });

  it("passes the rewritten prompt to the provider", async () => {
    generate.mockResolvedValueOnce(new Uint8Array([1]));
    await POST(req({ prompt: "a cat" }));
    expect(generate.mock.calls[0][0]).toMatch(/pencil sketch.*a cat|a cat.*pencil sketch/);
  });

  it("returns 400 for an empty prompt without calling the provider", async () => {
    const res = await POST(req({ prompt: "  " }));
    expect(res.status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
  });

  it("returns 429 once the hourly limit is used up", async () => {
    generate.mockResolvedValue(new Uint8Array([1]));
    for (let i = 0; i < 10; i++) expect((await POST(req({ prompt: "x" }))).status).toBe(200);
    expect((await POST(req({ prompt: "x" }))).status).toBe(429);
  });

  it("returns 502 when the provider throws", async () => {
    generate.mockRejectedValueOnce(new Error("refused"));
    expect((await POST(req({ prompt: "a cat" }))).status).toBe(502);
  });
});
