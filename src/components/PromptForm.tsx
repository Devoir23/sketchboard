"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBoard } from "@/lib/board/create";
import { generateImage } from "@/lib/generate/client";
import { loadImageFile } from "@/lib/image/load";
import { BoardError } from "@/lib/types";

type State = { kind: "idle" } | { kind: "generating" } | { kind: "ready"; image: string } | { kind: "building"; image: string } | { kind: "error"; message: string };

export function PromptForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  const fail = (e: unknown) => setState({ kind: "error", message: e instanceof BoardError ? e.message : "Something went wrong. Try again." });

  async function generate() {
    setState({ kind: "generating" });
    try {
      setState({ kind: "ready", image: await generateImage(prompt) });
    } catch (e) {
      fail(e);
    }
  }

  async function useThis(image: string) {
    setState({ kind: "building", image });
    try {
      const blob = await (await fetch(image)).blob();
      router.push(`/board/${await createBoard(await loadImageFile(blob), "prompt", prompt)}`);
    } catch (e) {
      fail(e);
    }
  }

  const busy = state.kind === "generating" || state.kind === "building";
  const image = state.kind === "ready" || state.kind === "building" ? state.image : null;

  return (
    <section className="prompt">
      <label>
        Describe your drawing
        <textarea value={prompt} maxLength={300} rows={3} onChange={(e) => setPrompt(e.target.value)} placeholder="a sleepy cat on a garden wall" />
      </label>
      <div className="controls">
        <button type="button" onClick={generate} disabled={busy || !prompt.trim()}>Generate</button>
      </div>
      {state.kind === "generating" && <div className="spinner" role="status" aria-label="Generating" />}
      {image && (
        <div className="generated">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Generated drawing" />
          <div className="controls">
            <button type="button" onClick={() => useThis(image)} disabled={busy}>Use this</button>
            <button type="button" onClick={generate} disabled={busy}>Regenerate</button>
          </div>
          {state.kind === "building" && <p>Building your board…</p>}
        </div>
      )}
      {state.kind === "error" && (
        <div>
          <p role="alert" className="error">{state.message}</p>
          <button type="button" onClick={generate}>Retry</button>
        </div>
      )}
    </section>
  );
}
