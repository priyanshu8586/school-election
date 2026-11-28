import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

let currentUser: { id: string; app_metadata: Record<string, unknown> } | null = null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: currentUser } }) } }),
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";
process.env.APP_BASE_URL = "https://vote.school.edu";

const { proxy } = await import("../proxy");
const req = (path: string, init: RequestInit = {}) => new NextRequest(`https://vote.school.edu${path}`, init as never);
const student = { id: "s1", app_metadata: { kind: "student" } };
const admin = { id: "a1", app_metadata: { kind: "admin" } };

beforeEach(() => { currentUser = null; });

describe("proxy: page guards", () => {
  it("sends anonymous visitors from /admin to the admin login", async () => {
    const r = await proxy(req("/admin"));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toContain("/admin/login");
  });
  it("sends anonymous visitors from /student to student login", async () => {
    const r = await proxy(req("/student"));
    expect(r.headers.get("location")).toContain("/login");
  });
  it("blocks a student session from /admin and nested admin pages", async () => {
    currentUser = student;
    for (const p of ["/admin", "/admin/students", "/admin/results"]) {
      const r = await proxy(req(p));
      expect(r.headers.get("location")).toContain("/admin/login");
    }
  });
  it("blocks an admin session from /student", async () => {
    currentUser = admin;
    expect((await proxy(req("/student"))).headers.get("location")).toContain("/login");
  });
  it("lets an admin reach /admin and the public admin login", async () => {
    currentUser = admin;
    expect((await proxy(req("/admin"))).headers.get("location")).toBeNull();
    currentUser = null;
    expect((await proxy(req("/admin/login"))).headers.get("location")).toBeNull();
  });
  it("leaves public pages open", async () => {
    expect((await proxy(req("/candidates"))).status).toBe(200);
  });
});

describe("proxy: API guards", () => {
  it("returns 401 for /api/admin without a session", async () => {
    const r = await proxy(req("/api/admin/students"));
    expect(r.status).toBe(401);
  });
  it("returns 403 for a student calling /api/admin", async () => {
    currentUser = student;
    expect((await proxy(req("/api/admin/students"))).status).toBe(403);
  });
  it("returns 403 for an admin calling /api/student", async () => {
    currentUser = admin;
    expect((await proxy(req("/api/student/vote", { method: "POST", headers: { origin: "https://vote.school.edu" } }))).status).toBe(403);
  });
  it("blocks cross-site POSTs (CSRF)", async () => {
    currentUser = student;
    const r = await proxy(req("/api/student/vote", { method: "POST", headers: { origin: "https://evil.example" } }));
    expect(r.status).toBe(403);
  });
  it("blocks POSTs with no Origin or Referer", async () => {
    expect((await proxy(req("/api/auth/logout", { method: "POST" }))).status).toBe(403);
  });
  it("allows same-origin POSTs", async () => {
    const r = await proxy(req("/api/auth/logout", { method: "POST", headers: { origin: "https://vote.school.edu" } }));
    expect(r.status).toBe(200);
  });
});
