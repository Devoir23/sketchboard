import { del, entries, get, set } from "idb-keyval";
import type { Board } from "./build";

const KEY = (id: string) => `board:${id}`;

export async function saveBoard(b: Board): Promise<void> {
  await set(KEY(b.id), b);
}

export async function loadBoard(id: string): Promise<Board | undefined> {
  return get<Board>(KEY(id));
}

export async function deleteBoard(id: string): Promise<void> {
  await del(KEY(id));
}

export async function listBoards(): Promise<Pick<Board, "id" | "createdAt" | "source">[]> {
  const all = await entries<string, Board>();
  return all
    .filter(([k]) => typeof k === "string" && k.startsWith("board:"))
    .map(([, b]) => ({ id: b.id, createdAt: b.createdAt, source: b.source }))
    .sort((a, b) => b.createdAt - a.createdAt);
}
