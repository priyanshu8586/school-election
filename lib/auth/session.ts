import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/database/server";
import { roleAllowed, sessionKind, type AdminRole } from "./identity";

export type Denied = { ok: false; status: 401 | 403 | 503; reason: "not_configured" | "unauthenticated" | "wrong_kind" | "inactive" | "mfa_required" | "role" };

export type StudentContext = {
  ok: true; supabase: SupabaseClient; user: User;
  student: { id: string; school_id: string; full_name: string; student_code: string; account_status: string; must_change_password: boolean };
};
export type AdminContext = {
  ok: true; supabase: SupabaseClient; user: User;
  admin: { id: string; school_id: string; full_name: string; roles: string[] };
};

/** Authoritative student check: session, account class, and an active roster row (read through RLS). */
export async function getStudentContext(): Promise<StudentContext | Denied> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, status: 503, reason: "not_configured" };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, reason: "unauthenticated" };
  if (sessionKind(user) !== "student") return { ok: false, status: 403, reason: "wrong_kind" };
  const { data: student } = await supabase
    .from("students")
    .select("id,school_id,full_name,student_code,account_status,must_change_password")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (!student || student.account_status !== "active") return { ok: false, status: 403, reason: "inactive" };
  return { ok: true, supabase, user, student };
}

/** Authoritative admin check: session, account class, active admin row, MFA (aal2), and role. */
export async function getAdminContext(required?: readonly AdminRole[], opts: { requireMfa?: boolean } = {}): Promise<AdminContext | Denied> {
  const requireMfa = opts.requireMfa ?? true;
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, status: 503, reason: "not_configured" };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, reason: "unauthenticated" };
  if (sessionKind(user) !== "admin") return { ok: false, status: 403, reason: "wrong_kind" };

  const { data: row } = await supabase
    .from("admins")
    .select("id,school_id,full_name,is_active,admin_roles(role)")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (!row || !row.is_active) return { ok: false, status: 403, reason: "inactive" };

  if (requireMfa) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== "aal2") return { ok: false, status: 403, reason: "mfa_required" };
  }

  const roles = ((row.admin_roles ?? []) as { role: string }[]).map((r) => r.role);
  if (!roleAllowed(roles, required)) return { ok: false, status: 403, reason: "role" };
  return { ok: true, supabase, user, admin: { id: row.id, school_id: row.school_id, full_name: row.full_name, roles } };
}

/** For pages: redirect instead of returning. */
export async function requireStudent(): Promise<StudentContext> {
  const ctx = await getStudentContext();
  if (!ctx.ok) redirect("/login");
  return ctx;
}
export async function requireAdmin(required?: readonly AdminRole[]): Promise<AdminContext> {
  const ctx = await getAdminContext(required);
  if (ctx.ok) return ctx;
  redirect(ctx.reason === "mfa_required" ? "/admin/mfa" : ctx.reason === "role" ? "/admin?denied=1" : "/admin/login");
}

/** For route handlers: map a denial to an HTTP Response. */
export function denial(d: Denied): Response {
  const message = d.status === 401 ? "Not signed in." : d.status === 503 ? "The service is not configured." : "You do not have permission to do this.";
  return Response.json({ error: message, reason: d.reason === "mfa_required" ? "mfa_required" : undefined }, { status: d.status, headers: { "Cache-Control": "no-store" } });
}
