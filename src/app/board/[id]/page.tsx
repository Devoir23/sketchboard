"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { BoardViewer } from "@/components/BoardViewer";
import { ExportMenu } from "@/components/ExportMenu";
import type { Board } from "@/lib/board/build";
import { loadBoard } from "@/lib/board/store";

export default function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  useEffect(() => { loadBoard(id).then((b) => setBoard(b ?? null)); }, [id]);

  if (board === undefined) return <main><p>Loading…</p></main>;
  if (board === null) return <main><h1>Board not found</h1><Link href="/">Back to start</Link></main>;
  return <main><Link href="/">← New board</Link><BoardViewer board={board} /><ExportMenu board={board} /></main>;
}
