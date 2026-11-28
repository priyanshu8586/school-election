import { describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
vi.mock("@/lib/database/service", () => ({ createServiceClient: () => null, ASSET_BUCKET: "election-assets" }));
const audit = await import("../app/api/admin/audit/route");
const settings = await import("../app/api/admin/settings/route");
const as = (roles: string[], extra: FakeOpts = {}) => {
  fake = fakeSupabase({ user: { id: "a1", app_metadata: { kind: "admin" } }, aal: "aal2", admin: { id: "ad", school_id: "sc", full_name: "A", is_active: true, admin_roles: roles.map((role) => ({ role })) }, ...extra });
};
const patch = (b: unknown) => new Request("http://x", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });

describe("audit and settings routes", () => {
  it("audit: signed out 401, non-auditor 403, bad source or cursor 400", async () => {
    fake = fakeSupabase({ user: null });
    expect((await audit.GET(new Request("http://x/api/admin/audit"))).status).toBe(401);
    as(["election_admin"]);
    expect((await audit.GET(new Request("http://x/api/admin/audit"))).status).toBe(403);
    as(["auditor"]);
    expect((await audit.GET(new Request("http://x/api/admin/audit?source=ballots"))).status).toBe(400);
    expect((await audit.GET(new Request("http://x/api/admin/audit?before=notadate"))).status).toBe(400);
  });
  it("settings: only a super admin can rename; name is validated", async () => {
    as(["election_admin"]);
    expect((await settings.PATCH(patch({ name: "New School" }))).status).toBe(403);
    as(["super_admin"]);
    expect((await settings.PATCH(patch({ name: "x" }))).status).toBe(400);
    expect((await settings.PATCH(patch({}))).status).toBe(400);
  });
});
