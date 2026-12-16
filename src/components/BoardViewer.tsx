"use client";
import { useCallback, useEffect, useState } from "react";
import type { Board } from "@/lib/board/build";
import { BoardCanvas } from "./BoardCanvas";
import { CompareSlider } from "./CompareSlider";
import { Filmstrip } from "./Filmstrip";
import { GuidancePanel } from "./GuidancePanel";

const PLAY_INTERVAL_MS = 2000;

export function BoardViewer({ board }: { board: Board }) {
  const total = board.stages.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [compare, setCompare] = useState(false);

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(total - 1, i))), [total]);

  useEffect(() => {
    if (!playing) return;
    if (index >= total - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setIndex((i) => i + 1), PLAY_INTERVAL_MS);
    return () => clearTimeout(t);
  }, [playing, index, total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(total - 1, i + 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      else if (e.key === " " && (e.target as HTMLElement)?.tagName !== "BUTTON") { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  const stage = board.stages[index];
  const previous = index > 0 ? board.stages[index - 1].image : undefined;

  return (
    <div className="board">
      <div className="board-main">
        {compare ? <CompareSlider stage={stage.image} final={board.final} /> : <BoardCanvas stage={stage.image} previous={previous} shapes={stage.shapes} focus={stage.focus} />}
        <div className="controls">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>Previous</button>
          <button type="button" onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
          <button type="button" onClick={() => go(index + 1)} disabled={index === total - 1}>Next</button>
          <button type="button" onClick={() => setCompare((c) => !c)} aria-pressed={compare}>Compare with final</button>
        </div>
      </div>
      <div className="board-side">
        <GuidancePanel stage={stage} index={index} total={total} />
        <Filmstrip stages={board.stages} index={index} onSelect={go} />
      </div>
    </div>
  );
}
