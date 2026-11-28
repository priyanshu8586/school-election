import "server-only";
import { getAdminContext, denial, type AdminContext } from "@/lib/auth/session";
import type { AdminRole } from "@/lib/auth/identity";
import { errors, json } from "./response";
import { dbErrorResponse } from "./db-errors";
import type { ZodType } from "zod";

export type Guard = { ctx: AdminContext } | { res: Response };

/** Authoritative admin + MFA + role check for a route handler. */
export async function guard(roles: readonly AdminRole[]): Promise<Guard> {
  const ctx = await getAdminContext(roles);
  return ctx.ok ? { ctx } : { res: denial(ctx) };
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<{ data: T } | { res: Response }> {
  const raw = await req.json().catch(() => null);
  const r = schema.safeParse(raw);
  if (!r.success) {
    const first = r.error.issues[0];
    return { res: json({ error: first?.message && first.message !== "Invalid input" ? `${first.path.join(".") || "request"}: ${first.message}` : "Invalid request." }, 400) };
  }
  return { data: r.data };
}

export const idParam = async (params: Promise<{ id: string }>) => {
  const { id } = await params;
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
};

export { errors, json, dbErrorResponse };

/** Records an admin action without any secrets (never pass passwords or tokens in detail). */
export async function audit(ctx: AdminContext, action: string, entityType: string, entityId?: string | null, detail: Record<string, unknown> = {}) {
  await ctx.supabase.rpc("log_admin_activity", { p_action: action, p_entity_type: entityType, p_entity_id: entityId ?? null, p_detail: detail });
}
