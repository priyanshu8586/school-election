import { audit, dbErrorResponse, guard, idParam, json, parseBody } from "@/lib/api/admin";
import { electionUpdate } from "@/lib/validation/schemas";

type Ctx = { params: Promise<{ id: string }> };
const SELECT = "id,name,description,banner_path,start_at,end_at,status,eligible_class_ids,eligible_section_ids,rules_text,results_visible,created_at,election_position_links(position_id,sort_order)";

export async function GET(_req: Request, ctx: Ctx) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard([]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("elections").select(SELECT).eq("id", id).eq("school_id", g.ctx.admin.school_id).maybeSingle();
  if (error) return dbErrorResponse(error);
  return data ? json({ item: data }) : json({ error: "Not found." }, 404);
}

/** Edit an election. The database refuses any change after voting has started. */
export async function PATCH(req: Request, ctx: Ctx) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, electionUpdate);
  if ("res" in b) return b.res;
  const { position_ids, ...fields } = b.data;
  if (Object.keys(fields).length === 0 && !position_ids) return json({ error: "Nothing to change." }, 400);

  if (Object.keys(fields).length) {
    const { data, error } = await g.ctx.supabase.from("elections").update(fields).eq("id", id).eq("school_id", g.ctx.admin.school_id).select("id").maybeSingle();
    if (error) return dbErrorResponse(error);
    if (!data) return json({ error: "Not found." }, 404);
  }
  if (position_ids) {
    const { error } = await g.ctx.supabase.rpc("replace_election_positions", { p_election: id, p_positions: position_ids });
    if (error) return dbErrorResponse(error);
  }
  await audit(g.ctx, "election_updated", "elections", id, { fields: [...Object.keys(fields), ...(position_ids ? ["positions"] : [])] });
  return json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("elections").delete().eq("id", id).eq("school_id", g.ctx.admin.school_id).select("id");
  if (error) return dbErrorResponse(error);
  if (!data?.length) return json({ error: "Not found." }, 404);
  await audit(g.ctx, "election_deleted", "elections", id);
  return json({ ok: true });
}
