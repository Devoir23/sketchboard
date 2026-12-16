"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buildBoard } from "@/lib/board/build";
import { fetchPlan } from "@/lib/plan/client";
import { saveBoard } from "@/lib/board/store";
import { loadImageFile } from "@/lib/image/load";
import { BoardError } from "@/lib/types";

export function UploadForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const raster = await loadImageFile(file);
      const board = await buildBoard(raster, "upload", fetchPlan);
      await saveBoard(board);
      router.push(`/board/${board.id}`);
    } catch (e) {
      setError(e instanceof BoardError ? e.message : "Something went wrong building the board.");
      setBusy(false);
    }
  }

  return (
    <section className="upload">
      <label className="drop">
        <span>{busy ? "Building your board…" : "Choose a drawing, painting or sketch"}</span>
        <input type="file" accept="image/*" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {busy && <div className="spinner" role="status" aria-label="Building your board" />}
      {error && <p role="alert" className="error">{error}</p>}
      <p className="notice">Uploaded art may be someone else&apos;s work. Your image stays in this browser and is not stored on a server.</p>
    </section>
  );
}
