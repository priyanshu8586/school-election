import { audit, dbErrorResponse, guard, idParam, json } from "@/lib/api/admin";

/** Calculates (or recalculates) tallies. Recalculating clears any recorded tie decisions; they stay in the audit log. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["results_manager"]);
  if ("res" in g) return g.res;
  const { error } = await g.ctx.supabase.rpc("finalize_results", { p_election: id });
  if (error) return dbErrorResponse(error);
  await audit(g.ctx, "results_finalized", "elections", id);
  return json({ ok: true });
}
