// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { Suspense } from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BoardError, type BoardErrorCode } from "@/lib/types";

const createBoard = vi.fn();
vi.mock("@/lib/board/create", () => ({ createBoard: (...a: unknown[]) => createBoard(...a) }));
vi.mock("@/lib/image/load", () => ({ loadImageFile: async () => ({ width: 100, height: 100, data: new Uint8ClampedArray(40000) }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { UploadForm } from "@/components/UploadForm";
import BoardPage from "@/app/board/[id]/page";

afterEach(() => { cleanup(); createBoard.mockReset(); });

const MESSAGES: Record<BoardErrorCode, string> = {
  "blank-image": "That image doesn't have enough detail to build steps. Try one with clearer lines.",
  "too-small": "That image is too small. Use one at least 64 px on each side.",
  "bad-file": "That file isn't an image we can read.",
  "generation-failed": "Couldn't generate a drawing. Try again.",
  "rate-limited": "You've reached the hourly limit. Try again later.",
};

describe("error states", () => {
  for (const [code, message] of Object.entries(MESSAGES)) {
    it(`BoardError ${code} renders its message and leaves the page usable`, async () => {
      createBoard.mockRejectedValueOnce(new BoardError(code as BoardErrorCode));
      render(<UploadForm />);
      const input = document.querySelector("input[type=file]") as HTMLInputElement;
      fireEvent.change(input, { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
      expect((await screen.findByRole("alert")).textContent).toBe(message);
      expect((document.querySelector("input[type=file]") as HTMLInputElement).disabled).toBe(false);
    });
  }

  it("an unexpected error shows a generic message", async () => {
    createBoard.mockRejectedValueOnce(new Error("kaboom"));
    render(<UploadForm />);
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/went wrong/);
  });

  it("unknown board id renders Board not found with a link home", async () => {
    const params = Promise.resolve({ id: "does-not-exist" });
    await act(async () => {
      render(<Suspense fallback={null}><BoardPage params={params} /></Suspense>);
      await params;
    });
    expect(await screen.findByText("Board not found")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to start" }).getAttribute("href")).toBe("/");
  });
});
