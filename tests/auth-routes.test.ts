import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonReq, type FakeOpts } from "./helpers";

let fake = fakeSupabase();
let configured = true;
vi.mock("@/lib/database/server", () => ({ createSupabaseServer: async () => (configured ? fake.client : null) }));
process.env.STUDENT_IDENTITY_DOMAIN = "students.test.invalid";

const student = await import("../app/api/auth/student/login/route");
const admin = await import("../app/api/auth/admin/login/route");
const use = (o: FakeOpts) => { fake = fakeSupabase(o); return fake; };
let n = 0;
const sid = () => `stu${++n}`; // unique per test so rate-limit buckets do not collide
const ipHdr = () => ({ "x-forwarded-for": `10.0.0.${++n}` });

const studentUser = { id: "u1", app_metadata: { kind: "student" } };
const adminUser = { id: "u2", app_metadata: { kind: "admin" } };

describe("POST /api/auth/student/login", () => {
  it("rejects malformed bodies with 400", async () => {
    use({});
    const r = await student.POST(jsonReq("http://x/api/auth/student/login", { studentId: "", password: "" }, ipHdr()));
    expect(r.status).toBe(400);
  });
  it("logs in an active student", async () => {
    use({ signInUser: studentUser, student: { account_status: "active", must_change_password: false } });
    const r = await student.POST(jsonReq("http://x", { studentId: sid(), password: "pw" }, ipHdr()));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, mustChangePassword: false });
  });
  it("flags a forced password change", async () => {
    use({ signInUser: studentUser, student: { account_status: "active", must_change_password: true } });
    const r = await student.POST(jsonReq("http://x", { studentId: sid(), password: "pw" }, ipHdr()));
    expect((await r.json()).mustChangePassword).toBe(true);
  });
  it("gives the SAME generic 401 for wrong password, wrong account kind, and inactive account", async () => {
    const bodies: string[] = [];
    const f1 = use({ signInError: true });
    bodies.push(await (await student.POST(jsonReq("http://x", { studentId: sid(), password: "bad" }, ipHdr()))).text());
    const f2 = use({ signInUser: adminUser });
    const r2 = await student.POST(jsonReq("http://x", { studentId: sid(), password: "pw" }, ipHdr()));
    bodies.push(await r2.text());
    const f3 = use({ signInUser: studentUser, student: { account_status: "suspended", must_change_password: false } });
    const r3 = await student.POST(jsonReq("http://x", { studentId: sid(), password: "pw" }, ipHdr()));
    bodies.push(await r3.text());
    expect(r2.status).toBe(401); expect(r3.status).toBe(401);
    expect(new Set(bodies).size).toBe(1);
    expect(f2.signOut).toHaveBeenCalled(); // wrong-kind session is discarded
    expect(f3.signOut).toHaveBeenCalled(); // inactive session is discarded
    expect(f1.signOut).not.toHaveBeenCalled();
  });
  it("rate-limits repeated attempts against one Student ID", async () => {
    use({ signInError: true });
    const id = sid();
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await student.POST(jsonReq("http://x", { studentId: id, password: "bad" }, ipHdr()))).status);
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
  it("returns 503 when Supabase is not configured", async () => {
    configured = false;
    try {
      const r = await student.POST(jsonReq("http://x", { studentId: sid(), password: "pw" }, ipHdr()));
      expect(r.status).toBe(503);
    } finally { configured = true; }
  });
});

describe("POST /api/auth/admin/login", () => {
  const email = () => `admin${++n}@school.edu`;
  it("rejects a student account on the admin login", async () => {
    const f = use({ signInUser: studentUser });
    const r = await admin.POST(jsonReq("http://x", { email: email(), password: "pw" }, ipHdr()));
    expect(r.status).toBe(401);
    expect(f.signOut).toHaveBeenCalled();
  });
  it("rejects a deactivated admin", async () => {
    use({ signInUser: adminUser, admin: { is_active: false } });
    expect((await admin.POST(jsonReq("http://x", { email: email(), password: "pw" }, ipHdr()))).status).toBe(401);
  });
  it("sends an admin without MFA to the MFA step", async () => {
    use({ signInUser: adminUser, admin: { is_active: true }, aal: "aal1" });
    const r = await admin.POST(jsonReq("http://x", { email: email(), password: "pw" }, ipHdr()));
    expect(await r.json()).toEqual({ ok: true, next: "/admin/mfa" });
  });
  it("sends an MFA-verified admin to the dashboard", async () => {
    use({ signInUser: adminUser, admin: { is_active: true }, aal: "aal2" });
    const r = await admin.POST(jsonReq("http://x", { email: email(), password: "pw" }, ipHdr()));
    expect(await r.json()).toEqual({ ok: true, next: "/admin" });
  });
});
