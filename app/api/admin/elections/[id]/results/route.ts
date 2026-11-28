import { dbErrorResponse, guard, idParam, json } from "@/lib/api/admin";
import { groupResults, type ResultRow } from "@/lib/results/group";

/** Finalized tallies with names. Only results managers and auditors; the database refuses before voting closes. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["results_manager", "auditor"]);
  if ("res" in g) return g.res;
  const [rows, el] = await Promise.all([
    g.ctx.supabase.rpc("results_overview", { p_election: id }),
    g.ctx.supabase.from("elections").select("id,name,status").eq("id", id).eq("school_id", g.ctx.admin.school_id).maybeSingle(),
  ]);
  if (rows.error) return dbErrorResponse(rows.error);
  if (!el.data) return json({ error: "Not found." }, 404);
  return json({ election: el.data, positions: groupResults((rows.data ?? []) as ResultRow[]) });
}
