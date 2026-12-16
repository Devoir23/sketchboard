import { describe, it, expect, vi } from "vitest";
import { cloudflareNotes, planProvider } from "@/lib/plan/cloudflare";
import type { PlanRequestBody } from "@/lib/plan/prompt";

const env = { CLOUDFLARE_ACCOUNT_ID: "acct", CLOUDFLARE_API_TOKEN: "tok-secret" };
const body: PlanRequestBody = {
  image: "data:image/jpeg;base64,AAAA",
  layers: [
    { id: "shapes", kind: "shapes", coverage: 0.2, preview: "data:image/jpeg;base64,BBBB" },
    { id: "outlines", kind: "outlines", coverage: 0.03, preview: "data:image/jpeg;base64,CCCC" },
  ],
};
const notes = [{ id: "shapes", title: "Block in the cat", guidance: "Sketch an oval body and a round head." }];
const reply = (content: string, status = 200) =>
  new Response(JSON.stringify({ success: true, result: { choices: [{ message: { content } }] } }), { status });

describe("cloudflareNotes", () => {
  it("sends the picture and the layer list to one vision model call and returns the notes", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(reply(JSON.stringify({ notes })));
    expect(await cloudflareNotes(body, env, fetchFn)).toEqual({ notes });
    expect(String(fetchFn.mock.calls[0][0])).toContain("/accounts/acct/ai/run/@cf/mistralai/mistral-small");
    const sent = JSON.parse(fetchFn.mock.calls[0][1].body);
    const parts = sent.messages.at(-1).content;
    expect(parts.some((p: { type: string; image_url?: { url: string } }) => p.type === "image_url" && p.image_url?.url === body.image)).toBe(true);
    const text = parts.find((p: { type: string }) => p.type === "text").text;
    expect(text).toContain('"shapes"');
    expect(text).toContain('"outlines"');
  });

  it("parses a reply wrapped in a code fence", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(reply("Here:\n```json\n" + JSON.stringify({ notes }) + "\n```"));
    expect(await cloudflareNotes(body, env, fetchFn)).toEqual({ notes });
  });

  it("throws a ProviderError carrying only the status when Cloudflare fails", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(new Response("bad tok-secret", { status: 401 }));
    const err = (await cloudflareNotes(body, env, fetchFn).catch((e) => e)) as { name: string; status: number; message: string };
    expect(err.name).toBe("ProviderError");
    expect(err.status).toBe(401);
    expect(err.message).not.toContain("tok-secret");
  });

  it("throws when the reply is not JSON", async () => {
    await expect(cloudflareNotes(body, env, vi.fn().mockResolvedValueOnce(reply("sorry, no")))).rejects.toThrow();
  });

  it("requires account id and token", async () => {
    await expect(cloudflareNotes(body, {}, vi.fn())).rejects.toThrow(/CLOUDFLARE/);
  });
});

describe("planProvider", () => {
  it("prefers Anthropic when its key is set", () => expect(planProvider({ ANTHROPIC_API_KEY: "k", ...env })).toBe("anthropic"));
  it("uses Cloudflare when only Cloudflare is configured", () => expect(planProvider(env)).toBe("cloudflare"));
  it("honours an explicit PLAN_PROVIDER", () => expect(planProvider({ PLAN_PROVIDER: "anthropic", ...env })).toBe("anthropic"));
  it("falls back to anthropic (which fails into the default plan) when nothing is configured", () => expect(planProvider({})).toBe("anthropic"));
});
