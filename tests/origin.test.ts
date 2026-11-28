import { describe, expect, it } from "vitest";
import { allowedOrigins, isMutating, isSameOrigin } from "../lib/security/origin";

const h = (o: Record<string, string>) => new Headers(o);
const allowed = ["https://vote.school.edu"];

describe("isSameOrigin", () => {
  it("accepts a matching Origin", () => expect(isSameOrigin(h({ origin: "https://vote.school.edu" }), allowed)).toBe(true));
  it("rejects a foreign Origin", () => expect(isSameOrigin(h({ origin: "https://evil.example" }), allowed)).toBe(false));
  it("falls back to Referer", () => expect(isSameOrigin(h({ referer: "https://vote.school.edu/login" }), allowed)).toBe(true));
  it("rejects when neither header is present", () => expect(isSameOrigin(h({}), allowed)).toBe(false));
  it("rejects a malformed Referer", () => expect(isSameOrigin(h({ referer: "not a url" }), allowed)).toBe(false));
});
describe("isMutating", () => {
  it("flags unsafe methods", () => {
    expect(isMutating("POST")).toBe(true);
    expect(isMutating("delete")).toBe(true);
    expect(isMutating("GET")).toBe(false);
  });
});

describe("allowedOrigins on Vercel", () => {
  const onVercel = { VERCEL: "1" };
  it("accepts the deployment's own host even when APP_BASE_URL is wrong or unset", () => {
    expect(allowedOrigins({ ...onVercel, APP_BASE_URL: "https://placeholder.vercel.app" }, "private-vault1.vercel.app"))
      .toContain("https://private-vault1.vercel.app");
    expect(isSameOrigin(h({ origin: "https://private-vault1.vercel.app" }), allowedOrigins(onVercel, "private-vault1.vercel.app"))).toBe(true);
  });
  it("still blocks a foreign origin", () => {
    expect(isSameOrigin(h({ origin: "https://evil.example" }), allowedOrigins(onVercel, "private-vault1.vercel.app"))).toBe(false);
  });
  it("does not trust the Host header when not on Vercel", () => {
    expect(allowedOrigins({}, "anything.example")).not.toContain("https://anything.example");
  });
  it("ignores a malformed host", () => {
    expect(allowedOrigins(onVercel, "evil.com/path?x").filter((o) => o.startsWith("https://"))).toEqual([]);
  });
  it("keeps APP_BASE_URL working", () => {
    expect(allowedOrigins({ ...onVercel, APP_BASE_URL: "https://vote.school.edu" }, "x.vercel.app")).toContain("https://vote.school.edu");
  });
});
