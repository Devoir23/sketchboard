const WINDOW_MS = 60 * 60 * 1000;
const PRUNE_ABOVE = 1000;

export type RateLimiter = { check(key: string, now?: number): boolean; reset(): void; size(): number };

const all: RateLimiter[] = [];

/** In-memory sliding-window limiter: `limit` hits per hour per key. Stale keys are pruned so memory stays bounded. */
export function createRateLimiter(limit: number): RateLimiter {
  const hits = new Map<string, number[]>();
  const limiter: RateLimiter = {
    check(key, now = Date.now()) {
      if (hits.size > PRUNE_ABOVE)
        for (const [k, times] of hits) if (now - times[times.length - 1] >= WINDOW_MS) hits.delete(k);
      const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
      if (recent.length >= limit) { hits.set(key, recent); return false; }
      recent.push(now);
      hits.set(key, recent);
      return true;
    },
    reset: () => hits.clear(),
    size: () => hits.size,
  };
  all.push(limiter);
  return limiter;
}

export function resetAllLimiters(): void {
  all.forEach((l) => l.reset());
}

/**
 * Client key for limiting: the LAST X-Forwarded-For entry, which is the hop our own proxy appended.
 * The first entry is client-controlled and trivially spoofed. With no header every caller shares one bucket.
 */
export function clientIp(request: Request): string {
  const parts = request.headers.get("x-forwarded-for")?.split(",").map((p) => p.trim()).filter(Boolean);
  return parts?.length ? parts[parts.length - 1] : "local";
}
