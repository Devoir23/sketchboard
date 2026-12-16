import type { Raster } from "@/lib/types";
import { fetchPlan } from "@/lib/plan/client";
import { buildBoard, type Board } from "./build";
import { saveBoard } from "./store";

/** Builds a board (AI plan with default fallback), saves it, and returns its id. */
export async function createBoard(raster: Raster, source: Board["source"], prompt?: string): Promise<string> {
  const board = await buildBoard(raster, source, fetchPlan, prompt);
  await saveBoard(board);
  return board.id;
}
