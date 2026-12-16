import { describe, it, expect } from "vitest";
import { validatePlan, defaultPlan, applyNotes, type Plan } from "@/lib/plan/schema";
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

describe("applyNotes", () => {
  const layers = ids("shapes", "outlines", "detail", "remainder");
  const note = (id: string) => ({ id, title: `T ${id}`, guidance: `G ${id}` });

  it("keeps the default pacing and takes each stage's text from its notes", () => {
    const plan = applyNotes(layers, { notes: layers.map((l) => note(l.id)) });
    const base = defaultPlan(layers);
    expect(plan.stages.map((s) => s.layerIds)).toEqual(base.stages.map((s) => s.layerIds));
    expect(plan.stages[0].title).toBe("T shapes");
    expect(plan.stages[0].guidance).toBe("G shapes");
    expect(validatePlan(plan, layers).ok).toBe(true);
  });

  it("falls back to the generic text for a layer with no note and ignores unknown ids", () => {
    const plan = applyNotes(layers, { notes: [note("shapes"), note("ghost")] });
    expect(plan.stages[0].title).toBe("T shapes");
    expect(plan.stages[1].title).toBe(defaultPlan(layers).stages[1].title);
  });

  it("trims over-long text to the schema limits", () => {
    const plan = applyNotes(layers, { notes: [{ id: "shapes", title: "x".repeat(200), guidance: "y".repeat(900) }] });
    expect(plan.stages[0].title.length).toBeLessThanOrEqual(60);
    expect(plan.stages[0].guidance.length).toBeLessThanOrEqual(400);
    expect(validatePlan(plan, layers).ok).toBe(true);
  });

  it("returns the default plan for garbage", () => {
    expect(applyNotes(layers, "nope")).toEqual(defaultPlan(layers));
    expect(applyNotes(layers, { notes: "nope" })).toEqual(defaultPlan(layers));
  });
});

describe("defaultPlan stage sizes", () => {
  it("gives every layer its own stage when there are 8 layers or fewer, so no single step is huge", () => {
    const plan = defaultPlan(tonal);
    expect(plan.stages).toHaveLength(tonal.length);
    expect(plan.stages.every((s) => s.layerIds.length === 1)).toBe(true);
  });

  it("groups tone/colour layers only when there are more than 8 layers", () => {
    const many = ids("shapes", "outlines", "detail", "colour-1", "colour-2", "colour-3", "colour-4", "colour-5", "colour-6", "remainder");
    const plan = defaultPlan(many);
    expect(plan.stages.length).toBeLessThanOrEqual(8);
    expect(plan.stages.length).toBeGreaterThan(5);
  });
});

describe("defaultPlan merges layers that add too little", () => {
  // A layer whose `dark` pixels are black, on a 100x100 page.
  function weighted(id: string, dark: number): Layer {
    const data = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = 0; i < dark; i++) data.set([0, 0, 0, 255], i * 4);
    return { id, kind: id.replace(/-\d+$/, "") as LayerKind, pixels: { width: 100, height: 100, data } };
  }

  it("folds tiny layers into a neighbour so every stage adds a visible amount", () => {
    const layers = [weighted("shapes", 2000), weighted("outlines", 2000), weighted("detail", 1500), weighted("tone-1", 1500), weighted("tone-2", 100), weighted("remainder", 60)];
    const plan = defaultPlan(layers);
    expect(validatePlan(plan, layers).ok).toBe(true);
    expect(plan.stages.length).toBeLessThan(layers.length);
    const mass = (ids: string[]) => ids.reduce((a, id) => a + Number(layers.find((l) => l.id === id)!.pixels.data.filter((_, i) => i % 4 === 3 && _ > 0).length), 0);
    const total = mass(layers.map((l) => l.id));
    for (const st of plan.stages) expect(mass(st.layerIds) / total).toBeGreaterThanOrEqual(0.08);
  });

  it("names a merged stage after its heaviest layer", () => {
    const layers = [weighted("shapes", 2000), weighted("outlines", 2000), weighted("detail", 1500), weighted("tone-1", 1500), weighted("remainder", 50)];
    const plan = defaultPlan(layers);
    const merged = plan.stages.find((s) => s.layerIds.length > 1);
    expect(merged?.layerIds).toEqual(["tone-1", "remainder"]);
    expect(merged?.title).toMatch(/shading/i);
  });

  it("keeps at least 4 stages even when most layers are tiny", () => {
    const layers = [weighted("shapes", 3000), weighted("outlines", 3000), weighted("detail", 120), weighted("remainder", 60)];
    const plan = defaultPlan(layers);
    expect(plan.stages).toHaveLength(4);
    expect(validatePlan(plan, layers).ok).toBe(true);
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
