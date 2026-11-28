import "server-only";
import type { ZodType } from "zod";
import type { AdminRole } from "@/lib/auth/identity";
import type { AdminContext } from "@/lib/auth/session";
import { audit, dbErrorResponse, guard, idParam, json, parseBody } from "./admin";

type Cfg = {
  table: string;            // table name, also used as audit entity type
  select: string;           // columns returned to the admin UI
  orderBy: string;
  writeRoles: readonly AdminRole[];
  create: ZodType<Record<string, unknown>>;
  patch: ZodType<Record<string, unknown>>;
  /** Extra server-side columns added on create (for example created_by). Never taken from the body. */
  extra?: (ctx: AdminContext) => Record<string, unknown>;
};

/**
 * Shared CRUD handlers for simple school-scoped tables (houses, positions).
 * Reads: any MFA-verified admin of the school (RLS decides what rows come back).
 * Writes: only `writeRoles`; school_id always comes from the session, never the body.
 * Authorization is enforced here AND by RLS and triggers in the database.
 */
export function crudHandlers(cfg: Cfg) {
  return {
    async list() {
      const g = await guard([]);
      if ("res" in g) return g.res;
      const { data, error } = await g.ctx.supabase.from(cfg.table).select(cfg.select).order(cfg.orderBy).limit(500);
      return error ? dbErrorResponse(error) : json({ items: data });
    },
    async create(req: Request) {
      const g = await guard(cfg.writeRoles);
      if ("res" in g) return g.res;
      const b = await parseBody(req, cfg.create);
      if ("res" in b) return b.res;
      const { data, error } = await g.ctx.supabase.from(cfg.table)
        .insert({ ...b.data, ...(cfg.extra?.(g.ctx) ?? {}), school_id: g.ctx.admin.school_id }).select(cfg.select).single();
      if (error) return dbErrorResponse(error);
      await audit(g.ctx, `${cfg.table}_created`, cfg.table, (data as unknown as { id: string }).id);
      return json({ item: data }, 201);
    },
    async update(req: Request, ctx: { params: Promise<{ id: string }> }) {
      const id = await idParam(ctx.params);
      if (!id) return json({ error: "Not found." }, 404);
      const g = await guard(cfg.writeRoles);
      if ("res" in g) return g.res;
      const b = await parseBody(req, cfg.patch);
      if ("res" in b) return b.res;
      if (Object.keys(b.data).length === 0) return json({ error: "Nothing to change." }, 400);
      const { data, error } = await g.ctx.supabase.from(cfg.table).update(b.data)
        .eq("id", id).eq("school_id", g.ctx.admin.school_id).select(cfg.select).maybeSingle();
      if (error) return dbErrorResponse(error);
      if (!data) return json({ error: "Not found." }, 404);
      await audit(g.ctx, `${cfg.table}_updated`, cfg.table, id, { fields: Object.keys(b.data) });
      return json({ item: data });
    },
    async remove(_req: Request, ctx: { params: Promise<{ id: string }> }) {
      const id = await idParam(ctx.params);
      if (!id) return json({ error: "Not found." }, 404);
      const g = await guard(cfg.writeRoles);
      if ("res" in g) return g.res;
      const { data, error } = await g.ctx.supabase.from(cfg.table).delete()
        .eq("id", id).eq("school_id", g.ctx.admin.school_id).select("id");
      if (error) return dbErrorResponse(error);
      if (!data?.length) return json({ error: "Not found." }, 404);
      await audit(g.ctx, `${cfg.table}_deleted`, cfg.table, id);
      return json({ ok: true });
    },
  };
}
