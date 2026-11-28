import { describe, expect, it } from "vitest";
import { MemoryRateLimiter } from "../lib/security/rate-limit";

describe("MemoryRateLimiter", () => {
  it("blocks after the limit and recovers after the window", () => {
    let t = 0;
    const l = new MemoryRateLimiter(() => t);
    for (let i = 0; i < 3; i++) expect(l.hit("k", 3, 1000)).toBe(true);
    expect(l.hit("k", 3, 1000)).toBe(false);
    t = 1001;
    expect(l.hit("k", 3, 1000)).toBe(true);
  });
  it("tracks keys independently", () => {
    const l = new MemoryRateLimiter(() => 0);
    expect(l.hit("a", 1, 1000)).toBe(true);
    expect(l.hit("a", 1, 1000)).toBe(false);
    expect(l.hit("b", 1, 1000)).toBe(true);
  });
  it("keeps memory bounded", () => {
    const l = new MemoryRateLimiter(() => 0, 50);
    for (let i = 0; i < 500; i++) l.hit(`k${i}`, 1, 1000);
    expect((l as unknown as { buckets: Map<string, unknown> }).buckets.size).toBeLessThanOrEqual(50);
  });
});
