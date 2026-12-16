import { describe, it, expect } from "vitest";
import { buildPlanRequest, type PlanRequestBody } from "@/lib/plan/prompt";

const body: PlanRequestBody = {
  image: "data:image/jpeg;base64,AAAA",
  layers: [
    { id: "shapes", kind: "shapes", coverage: 0.2, preview: "data:image/jpeg;base64,BBBB" },
    { id: "outlines", kind: "outlines", coverage: 0.05, preview: "data:image/jpeg;base64,CCCC" },
  ],
};

describe("buildPlanRequest", () => {
  it("sets the model and forces submit_plan", () => {
    const req = buildPlanRequest(body);
    expect(req.model).toBe("claude-sonnet-5-5");
    expect(req.tool_choice).toEqual({ type: "tool", name: "submit_plan" });
    expect(req.tools?.[0]).toMatchObject({ name: "submit_plan" });
  });

  it("sends the image and one preview per layer, and names every layer id", () => {
    const req = buildPlanRequest(body);
    const content = req.messages[0].content as { type: string; text?: string }[];
    expect(content.filter((c) => c.type === "image")).toHaveLength(3);
    const text = content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
    expect(text).toContain("shapes");
    expect(text).toContain("outlines");
  });

  it("tells the model the rules for stages", () => {
    const system = String(buildPlanRequest(body).system);
    expect(system).toMatch(/4 to 8 stages/);
    expect(system).toMatch(/exactly once/);
  });
});
