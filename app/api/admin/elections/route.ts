import { audit, dbErrorResponse, guard, json, parseBody } from "@/lib/api/admin";
import { electionCreate } from "@/lib/validation/schemas";

const SELECT = "id,name,description,banner_path,start_at,end_at,status,eligible_class_ids,eligible_section_ids,rules_text,results_visible,created_at,election_position_links(position_id)";

export async function GET() {
  const g = await guard([]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("elections").select(SELECT).eq("school_id", g.ctx.admin.school_id).order("start_at", { ascending: false }).limit(100);
  return error ? dbErrorResponse(error) : json({ items: data });
}

/** Creates a DRAFT election and attaches its positions.  */
export async function POST(req: Request) {
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, electionCreate);
  if ("res" in b) return b.res;
  const { position_ids, ...fields } = b.data;
  const sb = g.ctx.supabase;

  const { data: election, error } = await sb.from("elections")
    .insert({ ...fields, school_id: g.ctx.admin.school_id, created_by: g.ctx.admin.id }).select("id").single();
  if (error) return dbErrorResponse(error);

  const { error: linkErr } = await sb.from("election_position_links")
    .insert(position_ids.map((position_id, i) => ({ election_id: election.id, position_id, sort_order: i })));
  if (linkErr) {
    await sb.from("elections").delete().eq("id", election.id); // still a draft, so deletable
    return dbErrorResponse(linkErr);
  }
  await audit(g.ctx, "election_created", "elections", election.id);
  return json({ id: election.id }, 201);
}
