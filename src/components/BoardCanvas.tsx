"use client";
import { useEffect, useMemo, useRef } from "react";
import { drawRaster } from "@/lib/image/canvas";
import { emphasizeNew } from "@/lib/stages/emphasize";
import type { Shape } from "@/lib/plan/schema";
import type { Raster } from "@/lib/types";

type Props = {
  stage: Raster;
  previous?: Raster;
  shapes?: Shape[];
  focus?: { x: number; y: number; w: number; h: number };
};

export function BoardCanvas({ stage, previous, shapes, focus }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = useMemo(() => emphasizeNew(stage, previous), [stage, previous]);
  useEffect(() => drawRaster(ref.current, shown), [shown]);

  return (
    <div className="board-canvas" style={{ aspectRatio: `${stage.width} / ${stage.height}` }}>
      <canvas ref={ref} aria-label="Current drawing stage" />
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="overlay" aria-hidden="true">
        {focus && <rect x={focus.x} y={focus.y} width={focus.w} height={focus.h} className="focus" />}
        {shapes?.map((s, i) => {
          const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1);
          if (s.type === "line") return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} className="construction" />;
          if (s.type === "rect") return <rect key={i} x={x} y={y} width={w} height={h} className="construction" />;
          return <ellipse key={i} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} className="construction" />;
        })}
      </svg>
    </div>
  );
}
