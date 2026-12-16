import { jsPDF } from "jspdf";
import type { Board } from "@/lib/board/build";

const PAGE = { width: 210, height: 297, margin: 15 };

/** One A4 page per stage: title, image, guidance. The last stage is the final image. */
export function buildPdfDoc(board: Board): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const contentWidth = PAGE.width - PAGE.margin * 2;
  board.stages.forEach((stage, i) => {
    if (i > 0) doc.addPage();
    doc.setFontSize(11).setTextColor(100);
    doc.text(`Step ${i + 1} of ${board.stages.length}`, PAGE.margin, PAGE.margin + 4);
    doc.setFontSize(18).setTextColor(20);
    doc.text(stage.title, PAGE.margin, PAGE.margin + 13, { maxWidth: contentWidth });
    const imgW = contentWidth;
    const imgH = Math.min((imgW * stage.image.height) / stage.image.width, 170);
    doc.addImage({ data: stage.image.data, width: stage.image.width, height: stage.image.height }, "RGBA", PAGE.margin, PAGE.margin + 20, imgW, imgH, undefined, "FAST");
    doc.setFontSize(12).setTextColor(40);
    doc.text(stage.guidance, PAGE.margin, PAGE.margin + 28 + imgH, { maxWidth: contentWidth });
  });
  return doc;
}

export function buildPdf(board: Board): Blob {
  return buildPdfDoc(board).output("blob");
}
