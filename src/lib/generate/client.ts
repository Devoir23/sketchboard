import { BoardError } from "@/lib/types";

/** Generates a drawing for the prompt. Resolves with a PNG data URL, or throws a BoardError. */
export async function generateImage(prompt: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt }) });
  } catch {
    throw new BoardError("generation-failed");
  }
  if (res.status === 429) throw new BoardError("rate-limited");
  if (!res.ok) throw new BoardError("generation-failed");
  const { image } = (await res.json()) as { image?: string };
  if (!image) throw new BoardError("generation-failed");
  return image;
}
