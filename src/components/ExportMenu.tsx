"use client";
import type { Board } from "@/lib/board/build";
import { drawRaster } from "@/lib/image/canvas";
import { buildContactSheet } from "@/lib/export/sheet";
import { buildPdf } from "@/lib/export/pdf";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportMenu({ board }: { board: Board }) {
  function pngSheet() {
    const canvas = document.createElement("canvas");
    drawRaster(canvas, buildContactSheet(board));
    canvas.toBlob((b) => b && download(b, "sketchboard-steps.png"), "image/png");
  }
  return (
    <div className="controls" role="group" aria-label="Export">
      <button type="button" onClick={pngSheet}>Download PNG sheet</button>
      <button type="button" onClick={() => download(buildPdf(board), "sketchboard-steps.pdf")}>Download PDF</button>
    </div>
  );
}
