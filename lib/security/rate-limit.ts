/**
 * Fixed-window rate limiter. In-memory only: counts are per server instance and reset
 * on restart. On a multi-instance or serverless host, swap in a shared store (for
 * example Upstash Redis) behind the same `RateLimiter` interface before production.
 */
export interface RateLimiter {
  /** Returns true if the action is allowed, false if the limit is exceeded. */
  hit(key: string, limit: number, windowMs: number): boolean;
}

export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  constructor(private now: () => number = Date.now, private maxKeys = 10_000) {}

  hit(key: string, limit: number, windowMs: number): boolean {
    const t = this.now();
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= t) {
      if (this.buckets.size >= this.maxKeys) this.prune(t);
      this.buckets.set(key, { count: 1, resetAt: t + windowMs });
      return true;
    }
    b.count += 1;
    return b.count <= limit;
  }

  private prune(t: number) {
    for (const [k, v] of this.buckets) if (v.resetAt <= t) this.buckets.delete(k);
    if (this.buckets.size >= this.maxKeys) this.buckets.clear(); // fail safe: bounded memory
  }
}

export const limiter: RateLimiter = new MemoryRateLimiter();

export function clientIp(headers: { get(name: string): string | null }): string {
  // Only trustworthy behind a proxy that sets/overwrites x-forwarded-for (Vercel does).
  const xff = headers.get("x-forwarded-for");
  return (xff?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown").slice(0, 64);
}

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
