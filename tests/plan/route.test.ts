import { beforeEach, describe, it, expect, vi } from "vitest";

const create = vi.fn();
vi.mock("@/lib/plan/anthropic", () => ({ getClient: () => ({ messages: { create } }) }));

import { POST } from "@/app/api/plan/route";

const goodBody = {
  image: "data:image/jpeg;base64,AAAA",
  layers: [{ id: "shapes", kind: "shapes", coverage: 0.2, preview: "data:image/jpeg;base64,BBBB" }],
};
const req = (b: unknown) => new Request("http://x/api/plan", { method: "POST", body: JSON.stringify(b) });

beforeEach(() => { create.mockClear(); });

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
});
