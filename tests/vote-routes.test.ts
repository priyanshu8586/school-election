import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
const vote = await import("../app/api/student/vote/route");
const sheet = await import("../app/api/student/ballot-sheet/route");
const use = (o: FakeOpts) => { fake = fakeSupabase(o); return fake; };

const E = "11111111-1111-4111-8111-111111111111";
const P = "22222222-2222-4222-8222-222222222222";
const C1 = "33333333-3333-4333-8333-333333333333";
let n = 0;
const ip = () => ({ "x-forwarded-for": `10.9.0.${++n}` });
const student = { id: `u${Math.random()}`, app_metadata: { kind: "student" } };
const active = (mustChange = false) => ({ id: "st1", school_id: "sc", full_name: "A B", student_code: "S1", account_status: "active", must_change_password: mustChange });
const post = (body: unknown) => vote.POST(jsonReq("http://x/api/student/vote", body, ip()));
const good = { electionId: E, positionId: P, candidateIds: [C1] };
const userFor = () => ({ ...student, id: `user-${++n}` });

describe("POST /api/student/vote", () => {
  it("rejects anonymous callers", async () => {
    use({ user: null });
    expect((await post(good)).status).toBe(401);
  });
  it("rejects admin sessions", async () => {
    use({ user: { id: "a", app_metadata: { kind: "admin" } } });
    expect((await post(good)).status).toBe(403);
  });
  it("rejects suspended students", async () => {
    use({ user: userFor(), student: { ...active(), account_status: "suspended" } });
    expect((await post(good)).status).toBe(403);
  });
  it("makes a student with a temporary password change it first", async () => {
    const f = use({ user: userFor(), student: active(true) });
    const r = await post(good);
    expect(r.status).toBe(403);
    expect((await r.json()).reason).toBe("password_change_required");
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it("validates the body", async () => {
    use({ user: userFor(), student: active() });
    for (const bad of [{}, { ...good, candidateIds: [] }, { ...good, candidateIds: ["nope"] }, { ...good, electionId: "x" }, { ...good, candidateIds: new Array(51).fill(C1) }]) {
      expect((await post(bad)).status).toBe(400);
    }
  });
  it("records a vote and returns only {status:'recorded'} (no choice, no receipt)", async () => {
    const f = use({ user: userFor(), student: active() });
    const r = await post(good);
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ status: "recorded" });
    expect(f.rpc).toHaveBeenCalledWith("cast_vote", { p_election: E, p_position: P, p_candidate_ids: [C1] });
  });
  it("ignores a forged student identity in the body", async () => {
    const f = use({ user: userFor(), student: active() });
    await post({ ...good, studentId: "SOMEONE-ELSE", student_id: "x", userId: "y" });
    const args = f.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(args).sort()).toEqual(["p_candidate_ids", "p_election", "p_position"]);
  });
  it.each([
    ["already_voted", 409], ["voting_not_open", 409], ["not_eligible_for_position", 403],
    ["invalid_candidate", 422], ["invalid_selection_count", 422], ["no_candidate_selected", 422],
  ])("maps database error %s to HTTP %i", async (msg, status) => {
    use({ user: userFor(), student: active(), rpc: () => ({ error: { message: msg } }) });
    const r = await post(good);
    expect(r.status).toBe(status);
    expect(JSON.stringify(await r.json())).not.toMatch(/\binsert\b|\bsql\b|postgres|relation|ballot_|violates/i);
  });
  it("hides unexpected database errors behind a generic 500", async () => {
    use({ user: userFor(), student: active(), rpc: () => ({ error: { message: 'relation "ballot_selections" violates something' } }) });
    const r = await post(good);
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("ballot_selections");
  });
  it("rate-limits a single account", async () => {
    use({ user: { ...student, id: "flooder" }, student: active() });
    const statuses: number[] = [];
    for (let i = 0; i < 45; i++) statuses.push((await post(good)).status);
    expect(statuses.slice(0, 40).every((s) => s === 201)).toBe(true);
    expect(statuses[40]).toBe(429);
  });
});

describe("GET /api/student/ballot-sheet", () => {
  const get = () => sheet.GET(new Request("http://x/api/student/ballot-sheet"));
  it("requires a student session", async () => { use({ user: null }); expect((await get()).status).toBe(401); });
  it("blocks students who must change their password", async () => {
    use({ user: userFor(), student: active(true) });
    expect((await get()).status).toBe(403);
  });
});
