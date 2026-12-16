import { beforeEach, describe, it, expect, vi } from "vitest";

const create = vi.fn();
vi.mock("@/lib/plan/anthropic", () => ({ getClient: () => ({ messages: { create } }) }));

import { POST } from "@/app/api/plan/route";
import { resetRateLimit } from "@/lib/generate/provider";

const goodBody = {
  image: "data:image/jpeg;base64,AAAA",
  layers: [{ id: "shapes", kind: "shapes", coverage: 0.2, preview: "data:image/jpeg;base64,BBBB" }],
};
const req = (b: unknown) => new Request("http://x/api/plan", { method: "POST", body: JSON.stringify(b) });

beforeEach(() => { create.mockClear(); resetRateLimit(); vi.restoreAllMocks(); });

describe("POST /api/plan", () => {
  it("returns 200 with the tool input when the SDK is mocked", async () => {
    const plan = { stages: [{ title: "t", guidance: "g", layerIds: ["shapes"] }] };
    create.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "submit_plan", input: plan }] });
    const res = await POST(req(goodBody));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(plan);
  });

  it("returns 502 when the SDK throws", async () => {
    create.mockRejectedValueOnce(new Error("down"));
    const res = await POST(req(goodBody));
    expect(res.status).toBe(502);
  });

  it("returns 502 when the response has no tool call", async () => {
    create.mockResolvedValueOnce({ content: [{ type: "text", text: "hi" }] });
    expect((await POST(req(goodBody))).status).toBe(502);
  });

  it("returns 400 on a body without layers", async () => {
    const res = await POST(req({ image: "x" }));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("returns 400 for an oversized image", async () => {
    const res = await POST(req({ ...goodBody, image: "data:image/jpeg;base64," + "A".repeat(600_000) }));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("returns 400 for a layer id that is too long", async () => {
    const res = await POST(req({ ...goodBody, layers: [{ ...goodBody.layers[0], id: "x".repeat(100) }] }));
    expect(res.status).toBe(400);
  });

  it("returns 429 once a client has used its hourly plan requests", async () => {
    create.mockResolvedValue({ content: [{ type: "tool_use", name: "submit_plan", input: { stages: [] } }] });
    const r = () => new Request("http://x/api/plan", { method: "POST", headers: { "x-forwarded-for": "5.5.5.5" }, body: JSON.stringify(goodBody) });
    for (let i = 0; i < 30; i++) expect((await POST(r())).status).toBe(200);
    expect((await POST(r())).status).toBe(429);
  });

  it("passes the request's abort signal to the SDK call", async () => {
    create.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "submit_plan", input: { stages: [] } }] });
    await POST(req(goodBody));
    expect(create.mock.calls[0][1]).toHaveProperty("signal");
  });

  it("logs a sanitised error (status, no secret) when the SDK throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValueOnce(Object.assign(new Error("invalid key sk-secret-123"), { status: 401 }));
    await POST(req(goodBody));
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("401");
    expect(logged).not.toContain("sk-secret-123");
  });

  it("returns 413 when the declared body is over 3 MB", async () => {
    const r = new Request("http://x/api/plan", { method: "POST", headers: { "content-length": "5000000" }, body: JSON.stringify(goodBody) });
    expect((await POST(r)).status).toBe(413);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("POST /api/plan with Cloudflare", () => {
  it("uses the Cloudflare planner when only Cloudflare is configured", async () => {
    vi.resetModules();
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
    const cfPlan = vi.fn().mockResolvedValue({ stages: [{ title: "t", guidance: "g", layerIds: ["shapes"] }] });
    vi.doMock("@/lib/plan/cloudflare", async (orig) => ({ ...(await orig<typeof import("@/lib/plan/cloudflare")>()), cloudflareNotes: cfPlan }));
    const { POST: post } = await import("@/app/api/plan/route");
    const res = await post(req(goodBody));
    expect(res.status).toBe(200);
    expect(cfPlan).toHaveBeenCalledOnce();
    vi.doUnmock("@/lib/plan/cloudflare");
    vi.unstubAllEnvs();
  });
});
