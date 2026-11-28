import { audit, dbErrorResponse, guard, idParam, json, parseBody } from "@/lib/api/admin";
import { tieResolution } from "@/lib/validation/schemas";

/** Settles a tied position: a random draw (only if the position's rule is a draw) or a recorded manual decision. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["results_manager"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, tieResolution);
  if ("res" in b) return b.res;
  const d = b.data;
  const { error } = d.method === "draw"
    ? await g.ctx.supabase.rpc("draw_tie", { p_election: id, p_position: d.positionId })
    : await g.ctx.supabase.rpc("resolve_tie", { p_election: id, p_position: d.positionId, p_winners: d.winners, p_method: d.method, p_note: d.note });
  if (error) return dbErrorResponse(error);
  await audit(g.ctx, "tie_resolved", "elections", id, { position_id: d.positionId, method: d.method });
  return json({ ok: true });
}
