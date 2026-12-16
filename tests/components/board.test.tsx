// @vitest-environment jsdom
import { afterEach, describe, it, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BoardViewer } from "@/components/BoardViewer";
import type { Board } from "@/lib/board/build";
import { makeRaster } from "../helpers/raster";

afterEach(cleanup);

function board(): Board {
  const mk = (title: string) => ({ title, guidance: `Guidance for ${title}`, layerIds: [title], image: makeRaster(8, 8) });
  return { id: "b", createdAt: 1, source: "upload", final: makeRaster(8, 8), stages: [mk("alpha"), mk("beta"), mk("gamma")] };
}

describe("BoardViewer", () => {
  it("shows stage 1 guidance first", () => {
    render(<BoardViewer board={board()} />);
    expect(screen.getByText("Guidance for alpha")).toBeTruthy();
    expect(screen.getByText(/Step 1 of 3/)).toBeTruthy();
  });

  it("next advances to stage 2 and previous goes back", () => {
    render(<BoardViewer board={board()} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Guidance for beta")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Guidance for alpha")).toBeTruthy();
  });

  it("previous is disabled on the first stage and next on the last", () => {
    render(<BoardViewer board={board()} />);
    expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("filmstrip click selects that stage", () => {
    render(<BoardViewer board={board()} />);
    fireEvent.click(screen.getByRole("button", { name: /Stage 3/ }));
    expect(screen.getByText("Guidance for gamma")).toBeTruthy();
  });

  it("arrow keys move between stages", () => {
    render(<BoardViewer board={board()} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Guidance for beta")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("Guidance for alpha")).toBeTruthy();
  });
});
