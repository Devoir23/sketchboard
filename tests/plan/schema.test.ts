import { describe, it, expect } from "vitest";
import { validatePlan, defaultPlan, type Plan } from "@/lib/plan/schema";
import type { Layer, LayerKind } from "@/lib/types";

function layer(id: string): Layer {
  const kind = id.replace(/-\d+$/, "") as LayerKind;
  return { id, kind, pixels: { width: 1, height: 1, data: new Uint8ClampedArray(4) } };
}
const ids = (...xs: string[]) => xs.map(layer);
const stage = (title: string, layerIds: string[]) => ({ title, guidance: `Do ${title}`, layerIds });

const tonal = ids("shapes", "outlines", "detail", "tone-1", "tone-2", "tone-3", "remainder");
const validPlan: Plan = {
  stages: [
    stage("Block in", ["shapes"]),
    stage("Outline", ["outlines"]),
    stage("Detail", ["detail"]),
    stage("Tones", ["tone-1", "tone-2", "tone-3"]),
    stage("Finish", ["remainder"]),
  ],
};

describe("validatePlan", () => {
  it("accepts a valid plan", () => {
    const r = validatePlan(validPlan, tonal);
    expect(r.ok).toBe(true);
  });

  it("rejects unknown layer id", () => {
    const bad = { stages: [...validPlan.stages.slice(0, 4), stage("Finish", ["remainder", "nope"])] };
    expect(validatePlan(bad, tonal).ok).toBe(false);
  });

  it("rejects a layer used twice", () => {
    const bad = { stages: [stage("A", ["shapes"]), stage("B", ["shapes", "outlines"]), ...validPlan.stages.slice(2)] };
    expect(validatePlan(bad, tonal).ok).toBe(false);
  });

  it("rejects stage order that contradicts layer order", () => {
    const bad = { stages: [stage("A", ["outlines"]), stage("B", ["shapes"]), ...validPlan.stages.slice(2)] };
    const r = validatePlan(bad, tonal);
    expect(r.ok).toBe(false);
  });

  it("rejects 12 stages", () => {
    const many = ids("shapes", "outlines", "detail", "tone-1", "tone-2", "tone-3", "colour-1", "colour-2", "colour-3", "colour-4", "colour-5", "remainder");
    const plan = { stages: many.map((l) => stage(l.id, [l.id])) };
    expect(validatePlan(plan, many).ok).toBe(false);
  });

  it("rejects when the remainder layer exists but is not in the last stage", () => {
    const bad = { stages: [...validPlan.stages.slice(0, 3), stage("Tones", ["tone-1", "tone-2", "tone-3"]), { ...stage("Finish", []), layerIds: [] }] };
    expect(validatePlan(bad, tonal).ok).toBe(false);
  });

  it("rejects shapes outside 0..1", () => {
    const bad = { stages: validPlan.stages.map((s, i) => (i === 0 ? { ...s, shapes: [{ type: "ellipse", x1: 0, y1: 0, x2: 1.5, y2: 1 }] } : s)) };
    expect(validatePlan(bad, tonal).ok).toBe(false);
  });

  it("accepts 3 stages when only 3 layers exist", () => {
    const three = ids("shapes", "outlines", "detail");
    const plan = { stages: three.map((l) => stage(l.id, [l.id])) };
    expect(validatePlan(plan, three).ok).toBe(true);
  });

  it("rejects an empty stages array without throwing, even with a remainder layer", () => {
    const layers = ids("outlines", "remainder");
    expect(() => validatePlan({ stages: [] }, layers)).not.toThrow();
    expect(validatePlan({ stages: [] }, layers).ok).toBe(false);
  });

  it("rejects non-object input with reasons", () => {
    const r = validatePlan("not a plan", tonal);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.length).toBeGreaterThan(0);
  });
});

describe("defaultPlan", () => {
  const sets: Record<string, Layer[]> = {
    line: ids("shapes", "outlines", "detail", "remainder"),
    "line without shapes": ids("outlines", "detail"),
    tonal,
    colour: ids("shapes", "outlines", "detail", "colour-1", "colour-2", "colour-3", "colour-4", "colour-5", "colour-6", "remainder"),
    "outlines and tones only": ids("outlines", "tone-1", "tone-2", "tone-3"),
    "single layer": ids("outlines"),
  };
  for (const [name, layers] of Object.entries(sets)) {
    it(`always passes validatePlan (${name})`, () => {
      const plan = defaultPlan(layers);
      const r = validatePlan(plan, layers);
      expect(r.ok, JSON.stringify(r)).toBe(true);
    });
  }
});
