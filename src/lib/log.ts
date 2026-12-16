/** Loggable summary of an error: its name and HTTP status only, never the message (which can echo keys). */
export function safeErrorInfo(e: unknown): { name: string; status?: number } {
  const err = e as { name?: unknown; status?: unknown } | null;
  return {
    name: typeof err?.name === "string" ? err.name : "UnknownError",
    ...(typeof err?.status === "number" ? { status: err.status } : {}),
  };
}
