"use client";
import { useEffect, useRef, useState } from "react";
import { drawRaster } from "@/lib/image/canvas";
import type { Raster } from "@/lib/types";

export function CompareSlider({ stage, final }: { stage: Raster; final: Raster }) {
  const a = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLCanvasElement>(null);
  const [pos, setPos] = useState(50);
  useEffect(() => drawRaster(a.current, stage), [stage]);
  useEffect(() => drawRaster(b.current, final), [final]);
  return (
    <div className="compare">
      <div className="compare-stack" style={{ aspectRatio: `${stage.width} / ${stage.height}` }}>
        <canvas ref={a} aria-label="This stage" />
        <canvas ref={b} aria-label="Final image" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      </div>
      <input type="range" min={0} max={100} value={pos} aria-label="Compare with final image" onChange={(e) => setPos(Number(e.target.value))} />
    </div>
  );
}
