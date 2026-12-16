"use client";
import { useEffect, useRef } from "react";
import { drawRaster } from "@/lib/image/canvas";
import type { Raster } from "@/lib/types";

function Thumb({ image }: { image: Raster }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawRaster(ref.current, image), [image]);
  return <canvas ref={ref} aria-hidden="true" />;
}

type Props = { stages: { title: string; image: Raster }[]; index: number; onSelect: (i: number) => void };

export function Filmstrip({ stages, index, onSelect }: Props) {
  return (
    <div className="filmstrip" role="group" aria-label="Stages">
      {stages.map((s, i) => (
        <button key={i} type="button" aria-label={`Stage ${i + 1}: ${s.title}`} aria-current={i === index} className={i === index ? "active" : ""} onClick={() => onSelect(i)}>
          <Thumb image={s.image} />
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}
