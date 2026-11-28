import { describe, expect, it } from "vitest";
import { loadBallotSheet } from "../lib/voting/ballot-sheet";

type Tables = Record<string, unknown[]>;
/** Chainable stand-in: every filter returns the builder, awaiting it yields the table rows. */
function fakeDb(tables: Tables, status: { position_id: string; voted: boolean }[]) {
  const builder = (rows: unknown[]) => {
    const b: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order"]) b[m] = () => b;
    b.then = (res: (v: unknown) => unknown) => res({ data: rows, error: null });
    return b;
  };
  return { from: (t: string) => builder(tables[t] ?? []), rpc: async () => ({ data: status, error: null }) } as never;
}

const now = new Date("2026-03-01T10:00:00Z");
const el = (id: string, start: string, end: string) => ({ id, name: id, start_at: start, end_at: end });
const cand = (id: string, pos: string) => ({ candidate_id: id, position_id: pos, full_name: id, class_name: "10", section_name: "A", house_name: null, house_color: null, photo_path: null, symbol_label: null, introduction: null });

describe("loadBallotSheet", () => {
  it("returns an empty sheet when no election is inside its voting window", async () => {
    const db = fakeDb({ elections: [el("past", "2026-02-01T00:00:00Z", "2026-02-02T00:00:00Z"), el("future", "2026-04-01T00:00:00Z", "2026-04-02T00:00:00Z")] }, []);
    const s = await loadBallotSheet(db, null, now);
    expect(s.election).toBeNull();
    expect(s.positions).toEqual([]);
  });
  it("builds positions, groups candidates, and counts completion", async () => {
    const db = fakeDb({
      elections: [el("live", "2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z")],
      election_positions: [
        { id: "p1", name: "Head Boy", description: null, max_votes_per_voter: 1, requires_house: false, is_active: true },
        { id: "p2", name: "House Captain", description: null, max_votes_per_voter: 1, requires_house: true, is_active: true },
      ],
      public_candidates: [cand("c1", "p1"), cand("c2", "p1"), cand("c3", "p2")],
    }, [{ position_id: "p1", voted: true }, { position_id: "p2", voted: false }]);
    const s = await loadBallotSheet(db, null, now);
    expect(s.total).toBe(2);
    expect(s.completed).toBe(1);
    expect(s.positions.find((p) => p.id === "p1")).toMatchObject({ voted: true });
    expect(s.positions.find((p) => p.id === "p1")!.candidates).toHaveLength(2);
    expect(s.positions.find((p) => p.id === "p2")!.candidates.map((c) => c.candidate_id)).toEqual(["c3"]);
  });
  it("never includes student IDs, position links, or anything resembling a choice", async () => {
    const db = fakeDb({
      elections: [el("live", "2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z")],
      election_positions: [{ id: "p1", name: "X", description: null, max_votes_per_voter: 1, requires_house: false, is_active: true }],
      public_candidates: [{ ...cand("c1", "p1"), student_code: "SECRET-1" }],
    }, [{ position_id: "p1", voted: false }]);
    const text = JSON.stringify(await loadBallotSheet(db, null, now));
    expect(text).not.toMatch(/student_code|SECRET-1|selected|chosen|choice/i);
  });
  it("shows no positions to a student with no authorizations", async () => {
    const db = fakeDb({ elections: [el("live", "2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z")] }, []);
    const s = await loadBallotSheet(db, null, now);
    expect(s.election?.id).toBe("live");
    expect(s.positions).toEqual([]);
  });
  it("uses the requested election when several are open", async () => {
    const db = fakeDb({ elections: [el("a", "2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z"), el("b", "2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z")] }, []);
    expect((await loadBallotSheet(db, "b", now)).election?.id).toBe("b");
    expect((await loadBallotSheet(db, "zzz", now)).election?.id).toBe("a");
  });
});
