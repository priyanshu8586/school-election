import { describe, expect, it } from "vitest";
import { canConfirm, toggleSelection } from "../lib/voting/selection";

describe("toggleSelection", () => {
  it("single-choice positions replace the previous pick", () => {
    expect(toggleSelection([], "a", 1)).toEqual(["a"]);
    expect(toggleSelection(["a"], "b", 1)).toEqual(["b"]);
  });
  it("clicking the chosen candidate again clears it", () => expect(toggleSelection(["a"], "a", 1)).toEqual([]));
  it("multi-choice positions add up to the limit, then ignore extra picks", () => {
    let s: string[] = [];
    for (const id of ["a", "b", "c", "d"]) s = toggleSelection(s, id, 3);
    expect(s).toEqual(["a", "b", "c"]);
    expect(toggleSelection(s, "b", 3)).toEqual(["a", "c"]);
  });
  it("does not mutate its input", () => {
    const cur = ["a"]; toggleSelection(cur, "b", 3); expect(cur).toEqual(["a"]);
  });
});
describe("canConfirm", () => {
  it("needs at least one and at most max", () => {
    expect(canConfirm([], 1)).toBe(false);
    expect(canConfirm(["a"], 1)).toBe(true);
    expect(canConfirm(["a", "b"], 1)).toBe(false);
    expect(canConfirm(["a", "b"], 2)).toBe(true);
  });
});
