import { describe, expect, it } from "vitest";
import { candidateCreate, electionCreate, house, position, studentCreate, studentPatch } from "../lib/validation/schemas";
import { dbErrorResponse } from "../lib/api/db-errors";
import { generateTempPassword } from "../lib/auth/temp-password";

const U = "00000000-0000-4000-8000-000000000001";

describe("validation schemas", () => {
  it("house: trims names, requires a hex colour, defaults active", () => {
    expect(house.parse({ name: "  Red House ", color_hex: "#D64545" })).toMatchObject({ name: "Red House", is_active: true, logo_path: null });
    expect(house.safeParse({ name: "x", color_hex: "red" }).success).toBe(false);
    expect(house.safeParse({ name: "", color_hex: "#D64545" }).success).toBe(false);
  });
  it("position: applies defaults and bounds", () => {
    expect(position.parse({ name: "Sports Captain" })).toMatchObject({ winner_count: 1, max_votes_per_voter: 1, requires_house: false, tie_rule: "manual_review" });
    expect(position.safeParse({ name: "X", winner_count: 0 }).success).toBe(false);
    expect(position.safeParse({ name: "Head Boy", tie_rule: "coin_flip" }).success).toBe(false);
  });
  it("candidate: Student ID is typed by the admin, school comes from the session, unknown keys are dropped", () => {
    const r = candidateCreate.parse({ election_id: U, position_id: U, student_code: "S100", school_id: "attacker", status: "approved" });
    expect(r).not.toHaveProperty("school_id");
    expect(r.house_id).toBeNull();
    expect(candidateCreate.safeParse({ election_id: "nope", position_id: U, student_code: "S100" }).success).toBe(false);
  });
  it("student: cannot set account kind, school or auth id through the body", () => {
    const r = studentCreate.parse({ student_code: "S1x", full_name: "Asha Rao", class_id: U, school_id: "x", auth_user_id: "y", account_status: "active" });
    expect(Object.keys(r).sort()).toEqual(["class_id", "full_name", "house_id", "is_eligible", "section_id", "student_code"]);
    expect(studentPatch.safeParse({ account_status: "pending" }).success).toBe(false);
  });
  it("election: end must be after start and at least one position is required", () => {
    const base = { name: "Head Election", start_at: "2026-12-01T09:00:00+05:30", end_at: "2026-12-01T15:00:00+05:30", position_ids: [U] };
    expect(electionCreate.safeParse(base).success).toBe(true);
    expect(electionCreate.safeParse({ ...base, end_at: "2026-12-01T08:00:00+05:30" }).success).toBe(false);
    expect(electionCreate.safeParse({ ...base, position_ids: [] }).success).toBe(false);
  });
});

describe("dbErrorResponse", () => {
  const body = async (e: Parameters<typeof dbErrorResponse>[0]) => { const r = dbErrorResponse(e); return [r.status, (await r.json()).error as string] as const; };
  it("maps known database rules to specific messages", async () => {
    expect(await body({ code: "23514", message: "house_required_for_position" })).toEqual([422, expect.stringMatching(/needs a house/)]);
    expect(await body({ code: "55006", message: "candidates_locked_after_voting_starts" })).toEqual([409, expect.stringMatching(/after voting has started/)]);
    expect(await body({ code: "23505", message: 'duplicate key value violates unique constraint "houses_school_name_uq"' })).toEqual([409, expect.stringMatching(/already exists/)]);
    expect(await body({ code: "23514", message: "section_not_in_class" })).toEqual([422, expect.stringMatching(/section/)]);
  });
  it("never leaks SQL internals for unknown errors", async () => {
    const [status, msg] = await body({ code: "XX000", message: 'relation "ballot_selections" column foo', details: "secret detail" });
    expect(status).toBe(500);
    expect(msg).not.toMatch(/ballot|secret|relation/);
  });
});

describe("generateTempPassword", () => {
  it("is 12 unambiguous characters and unpredictable", () => {
    const set = new Set(Array.from({ length: 200 }, () => generateTempPassword()));
    expect(set.size).toBe(200);
    for (const p of set) expect(p).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
  });
});
