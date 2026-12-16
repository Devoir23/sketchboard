// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PromptForm } from "@/components/PromptForm";
import { listBoards } from "@/lib/board/store";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function generate() {
  fireEvent.change(screen.getByLabelText("Describe your drawing"), { target: { value: "a cat on a wall" } });
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));
}

describe("PromptForm", () => {
  it("shows the generated image with Use this and Regenerate", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ image: "data:image/png;base64,AAAA" }), { status: 200 })));
    render(<PromptForm />);
    generate();
    expect(await screen.findByAltText("Generated drawing")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use this" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeTruthy();
  });

  it("generation failure shows an error and a retry button, no board is saved", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 502 })));
    render(<PromptForm />);
    generate();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't generate a drawing");
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(await listBoards()).toHaveLength(0);
  });

  it("a rate-limited response shows the hourly-limit message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429 })));
    render(<PromptForm />);
    generate();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("hourly limit"));
  });
});
