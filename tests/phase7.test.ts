import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
const service = { rpc: vi.fn(async () => ({ data: 2, error: null })) };
let serviceOn = true;
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
vi.mock("@/lib/database/service", () => ({ createServiceClient: () => (serviceOn ? service : null), ASSET_BUCKET: "election-assets" }));

const electionId = await import("../app/api/admin/elections/[id]/route");
const transition = await import("../app/api/admin/elections/[id]/transition/route");
const announcements = await import("../app/api/admin/announcements/route");
const dashboard = await import("../app/api/admin/dashboard/route");
const cron = await import("../app/api/cron/close-elections/route");
const { transitionBody, electionUpdate, announcement } = await import("@/lib/validation/schemas");
const { dbErrorResponse } = await import("@/lib/api/db-errors");

const ID = "00000000-0000-4000-8000-000000000001";
const params = { params: Promise.resolve({ id: ID }) };
const as = (roles: string[], extra: FakeOpts = {}) => {
  fake = fakeSupabase({ user: { id: "a1", app_metadata: { kind: "admin" } }, aal: "aal2", admin: { id: "ad", school_id: "sc", full_name: "A", is_active: true, admin_roles: roles.map((role) => ({ role })) }, ...extra });
};
const patch = (body: unknown) => new Request("http://x", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("election management routes", () => {
  it("transition: signed out 401, auditor 403, bad status 400, DB error is mapped", async () => {
    fake = fakeSupabase({ user: null });
    expect((await transition.POST(jsonReq("http://x", { to: "voting_open" }), params)).status).toBe(401);
    as(["auditor"]);
    expect((await transition.POST(jsonReq("http://x", { to: "voting_open" }), params)).status).toBe(403);
    as(["election_admin"]);
    expect((await transition.POST(jsonReq("http://x", { to: "bogus" }), params)).status).toBe(400);
    as(["election_admin"], { rpc: () => ({ error: { code: "23514", message: "illegal_status_transition draft -> voting_open" } }) });
    const r = await transition.POST(jsonReq("http://x", { to: "voting_open" }), params);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  });
  it("transition: calls the transition_election function and nothing else", async () => {
    as(["results_manager"]);
    const r = await transition.POST(jsonReq("http://x", { to: "voting_closed" }), params);
    expect(r.status).toBe(200);
    expect(fake.rpc).toHaveBeenCalledWith("transition_election", { p_election: ID, p_to: "voting_closed" });
  });
  it("PATCH and DELETE need election_admin and a valid id", async () => {
    as(["results_manager"]);
    expect((await electionId.PATCH(patch({ name: "New name" }), params)).status).toBe(403);
    expect((await electionId.DELETE(new Request("http://x"), params)).status).toBe(403);
    as(["election_admin"]);
    expect((await electionId.PATCH(patch({}), params)).status).toBe(400);
    expect((await electionId.PATCH(patch({ start_at: "2030-01-02T00:00:00Z", end_at: "2030-01-01T00:00:00Z" }), params)).status).toBe(400);
    expect((await electionId.PATCH(patch({ name: "x" }), { params: Promise.resolve({ id: "nope" }) })).status).toBe(404);
  });
  it("announcements: only election_admin writes; invalid bodies are 400", async () => {
    as(["student_manager"]);
    expect((await announcements.POST(jsonReq("http://x", { title: "Hello", body: "Body" }))).status).toBe(403);
    as(["election_admin"]);
    expect((await announcements.POST(jsonReq("http://x", { title: "x", body: "" }))).status).toBe(400);
  });
  it("dashboard needs a signed-in admin", async () => {
    fake = fakeSupabase({ user: null });
    expect((await dashboard.GET(new Request("http://x/api/admin/dashboard"))).status).toBe(401);
    fake = fakeSupabase({ user: { id: "s", app_metadata: { kind: "student" } } });
    expect((await dashboard.GET(new Request("http://x/api/admin/dashboard"))).status).toBe(403);
  });
});

describe("schemas", () => {
  it("transitionBody accepts only known statuses", () => {
    expect(transitionBody.safeParse({ to: "voting_open" }).success).toBe(true);
    expect(transitionBody.safeParse({ to: "deleted" }).success).toBe(false);
  });
  it("electionUpdate requires end after start when both are given", () => {
    expect(electionUpdate.safeParse({ start_at: "2030-01-01T00:00:00Z", end_at: "2030-01-02T00:00:00Z" }).success).toBe(true);
    expect(electionUpdate.safeParse({ start_at: "2030-01-02T00:00:00Z", end_at: "2030-01-01T00:00:00Z" }).success).toBe(false);
  });
  it("announcement: draft by default, expiry must follow publication", () => {
    const ok = announcement.parse({ title: "Polling day", body: "Bring your ID" });
    expect(ok.published_at).toBeNull();
    expect(announcement.safeParse({ title: "Polling day", body: "x", published_at: "2030-01-02T00:00:00Z", expires_at: "2030-01-01T00:00:00Z" }).success).toBe(false);
    expect(announcement.safeParse({ title: "Polling day", body: "x", audience: "everyone" }).success).toBe(false);
  });
});

describe("DB error mapping", () => {
  it.each(["illegal_status_transition draft -> archived", "outside_scheduled_voting_window", "positions_without_approved_candidates: 2", "no_active_positions_in_election", "results_not_finalized", "unresolved_ties_need_review", "position_has_candidates", "election_cannot_be_deleted: archive it instead"])(
    "maps %s to a 4xx with a readable message and no raw SQL", async (message) => {
      const res = dbErrorResponse({ code: "23514", message });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      const body = await res.json();
      expect(String(body.error).length).toBeGreaterThan(10);
    });
});

describe("cron close-elections", () => {
  const SECRET = "a-long-enough-secret-value";
  const call = (auth?: string) => cron.GET(new Request("http://x/api/cron/close-elections", { headers: auth ? { authorization: auth } : {} }));
  afterEach(() => { vi.unstubAllEnvs(); serviceOn = true; service.rpc.mockClear(); });
  it("is disabled without a strong CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer anything")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "short");
    expect((await call("Bearer short")).status).toBe(503);
  });
  it("rejects a missing or wrong secret and never touches the database", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong-secret-of-same-len!")).status).toBe(401);
    expect(service.rpc).not.toHaveBeenCalled();
  });
  it("runs close_expired_elections with the right secret", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    const r = await call(`Bearer ${SECRET}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ closed: 2, purged: 2 });
    expect(service.rpc).toHaveBeenCalledWith("close_expired_elections");
    expect(service.rpc).toHaveBeenCalledWith("purge_ai_interactions", { p_days: 90 });
  });
});
