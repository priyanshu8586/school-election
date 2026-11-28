import { audit, dbErrorResponse, guard, idParam, json, parseBody } from "@/lib/api/admin";
import { candidatePatch } from "@/lib/validation/schemas";
import { CANDIDATE_SELECT } from "@/lib/api/routes/candidates";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, candidatePatch);
  if ("res" in b) return b.res;
  if (Object.keys(b.data).length === 0) return json({ error: "Nothing to change." }, 400);
  const { data, error } = await g.ctx.supabase.from("candidates").update(b.data)
    .eq("id", id).eq("school_id", g.ctx.admin.school_id).select(CANDIDATE_SELECT).maybeSingle();
  if (error) return dbErrorResponse(error);
  if (!data) return json({ error: "Not found." }, 404);
  await audit(g.ctx, b.data.status ? `candidate_${b.data.status}` : "candidate_updated", "candidates", id, { fields: Object.keys(b.data) });
  return json({ item: data });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("candidates").delete().eq("id", id).eq("school_id", g.ctx.admin.school_id).select("id");
  if (error) return dbErrorResponse(error);
  if (!data?.length) return json({ error: "Not found." }, 404);
  await audit(g.ctx, "candidate_deleted", "candidates", id);
  return json({ ok: true });
}
