import { describe, expect, it } from "vitest";
import { isMutating, isSameOrigin } from "../lib/security/origin";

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
