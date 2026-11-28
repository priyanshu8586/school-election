import { describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
vi.mock("@/lib/database/service", () => ({ createServiceClient: () => null, ASSET_BUCKET: "election-assets" }));

const houses = await import("../app/api/admin/houses/route");
const houseId = await import("../app/api/admin/houses/[id]/route");
const positions = await import("../app/api/admin/positions/route");
const candidates = await import("../app/api/admin/candidates/route");
const students = await import("../app/api/admin/students/route");
const importer = await import("../app/api/admin/students/import/route");
const reset = await import("../app/api/admin/students/[id]/reset-password/route");
const upload = await import("../app/api/admin/upload/route");
const elections = await import("../app/api/admin/elections/route");

const ID = "00000000-0000-4000-8000-000000000001";
const params = { params: Promise.resolve({ id: ID }) };
const adminUser = { id: "a1", app_metadata: { kind: "admin" } };
const as = (roles: string[], extra: FakeOpts = {}) => {
  fake = fakeSupabase({ user: adminUser, aal: "aal2", admin: { id: "ad", school_id: "sc", full_name: "A", is_active: true, admin_roles: roles.map((role) => ({ role })) }, ...extra });
};
const post = (body: unknown) => jsonReq("http://x/api", body);

describe("admin API authorization (checked before any database write)", () => {
  it("401 when signed out, 403 for a student session", async () => {
    fake = fakeSupabase({ user: null });
    expect((await houses.POST(post({ name: "Red", color_hex: "#D64545" }))).status).toBe(401);
    fake = fakeSupabase({ user: { id: "s", app_metadata: { kind: "student" } } });
    expect((await houses.POST(post({ name: "Red", color_hex: "#D64545" }))).status).toBe(403);
    expect((await students.GET(new Request("http://x/api/admin/students"))).status).toBe(403);
  });
  it("403 with reason mfa_required when the admin has not completed the second factor", async () => {
    as(["super_admin"], { aal: "aal1" });
    const r = await houses.POST(post({ name: "Red", color_hex: "#D64545" }));
    expect(r.status).toBe(403);
    expect((await r.json()).reason).toBe("mfa_required");
  });
  it("each write is limited to the right role", async () => {
    as(["student_manager"]);
    expect((await houses.POST(post({ name: "Red", color_hex: "#D64545" }))).status).toBe(403);
    expect((await houseId.DELETE(new Request("http://x"), params)).status).toBe(403);
    expect((await positions.POST(post({ name: "Head Boy" }))).status).toBe(403);
    expect((await candidates.POST(post({}))).status).toBe(403);
    expect((await elections.POST(post({}))).status).toBe(403);
    expect((await upload.POST(new Request("http://x", { method: "POST" }))).status).toBe(403);
    expect((await reset.POST(new Request("http://x", { method: "POST" }), params)).status).toBe(403);
    as(["election_admin"]);
    expect((await students.POST(post({}))).status).toBe(403);
    expect((await importer.POST(new Request("http://x", { method: "POST" }))).status).toBe(403);
    as(["results_manager"]);
    expect((await candidates.POST(post({}))).status).toBe(403);
    as(["auditor"]);
    expect((await houses.POST(post({ name: "Red", color_hex: "#D64545" }))).status).toBe(403);
  });
  it("credential_manager can reach password reset but not student edits", async () => {
    as(["credential_manager"]);
    expect((await students.POST(post({}))).status).toBe(403);
    // reaches the handler: service role is not configured in this test, so it stops at 503 (not 403)
    expect((await reset.POST(new Request("http://x", { method: "POST" }), params)).status).toBe(503);
  });
  it("super_admin passes every role gate", async () => {
    as(["super_admin"]);
    expect((await houses.POST(post({ name: "", color_hex: "x" }))).status).toBe(400); // past the gate, fails validation
  });
});

describe("admin API validation", () => {
  it("rejects invalid bodies with 400 and a field-specific message", async () => {
    as(["election_admin"]);
    const r = await houses.POST(post({ name: "Red", color_hex: "red" }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/color_hex/);
    expect((await positions.POST(post({ name: "X" }))).status).toBe(400);
    expect((await candidates.POST(post({ election_id: "no", position_id: ID, student_code: "S1" }))).status).toBe(400);
  });
  it("rejects malformed IDs in the path with 404", async () => {
    as(["election_admin"]);
    const bad = { params: Promise.resolve({ id: "not-a-uuid" }) };
    expect((await houseId.DELETE(new Request("http://x"), bad)).status).toBe(404);
  });
  it("rejects an upload with an unknown kind or no file", async () => {
    as(["election_admin"]);
    const form = new FormData(); form.set("kind", "../../etc"); form.set("file", new File(["x"], "a.png"));
    expect((await upload.POST(new Request("http://x", { method: "POST", body: form }))).status).toBe(400);
    expect((await upload.POST(new Request("http://x", { method: "POST", body: new FormData() }))).status).toBe(400);
  });
});
