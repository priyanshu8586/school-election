import { describe, expect, it } from "vitest";
import { isUuid } from "../lib/security/uuid";

describe("isUuid", () => {
  it("accepts a valid UUID", () => expect(isUuid("00000000-0000-0000-0000-0000000000a1")).toBe(true));
  it("rejects injection-style and malformed input", () => {
    for (const bad of ["", "1", "abc", "' or 1=1 --", "00000000-0000-0000-0000-0000000000a1; drop table x"]) {
      expect(isUuid(bad)).toBe(false);
    }
  });
});
