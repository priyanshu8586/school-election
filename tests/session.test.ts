import { describe, expect, it, vi } from "vitest";
import { fakeSupabase, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => fake.client }));
const { getAdminContext, getStudentContext } = await import("../lib/auth/session");
const use = (o: FakeOpts) => { fake = fakeSupabase(o); };

const adminUser = { id: "a", app_metadata: { kind: "admin" } };
const row = (roles: string[], active = true) => ({ id: "ad1", school_id: "sc", full_name: "A", is_active: active, admin_roles: roles.map((role) => ({ role })) });

describe("getAdminContext", () => {
  it("denies anonymous callers (401)", async () => {
    use({ user: null });
    expect(await getAdminContext()).toMatchObject({ ok: false, status: 401 });
  });
  it("denies student sessions (403 wrong_kind)", async () => {
    use({ user: { id: "s", app_metadata: { kind: "student" } } });
    expect(await getAdminContext()).toMatchObject({ ok: false, status: 403, reason: "wrong_kind" });
  });
  it("denies inactive admins", async () => {
    use({ user: adminUser, admin: row(["super_admin"], false), aal: "aal2" });
    expect(await getAdminContext()).toMatchObject({ ok: false, reason: "inactive" });
  });
  it("requires MFA (aal2)", async () => {
    use({ user: adminUser, admin: row(["super_admin"]), aal: "aal1" });
    expect(await getAdminContext()).toMatchObject({ ok: false, reason: "mfa_required" });
  });
  it("enforces roles", async () => {
    use({ user: adminUser, admin: row(["election_admin"]), aal: "aal2" });
    expect(await getAdminContext(["results_manager"])).toMatchObject({ ok: false, status: 403, reason: "role" });
    expect(await getAdminContext(["election_admin"])).toMatchObject({ ok: true });
  });
  it("lets super_admin through any role check", async () => {
    use({ user: adminUser, admin: row(["super_admin"]), aal: "aal2" });
    expect(await getAdminContext(["auditor"])).toMatchObject({ ok: true });
  });
});

describe("getStudentContext", () => {
  const stu = { id: "s", app_metadata: { kind: "student" } };
  it("denies admin sessions", async () => {
    use({ user: adminUser });
    expect(await getStudentContext()).toMatchObject({ ok: false, reason: "wrong_kind" });
  });
  it("denies suspended students", async () => {
    use({ user: stu, student: { id: "1", account_status: "suspended" } });
    expect(await getStudentContext()).toMatchObject({ ok: false, reason: "inactive" });
  });
  it("accepts active students", async () => {
    use({ user: stu, student: { id: "1", account_status: "active", must_change_password: false } });
    expect(await getStudentContext()).toMatchObject({ ok: true });
  });
});
