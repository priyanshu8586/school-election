import { dbErrorResponse, guard, idParam, json, parseBody } from "@/lib/api/admin";
import { transitionBody } from "@/lib/validation/schemas";

/**
 * Status change (start, close, publish, archive...). transition_election() in SQL is the
 * authority: it checks the exact role, the legal step, the voting window and readiness
 * conditions, and writes the audit log. This route only validates input and relays errors.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["election_admin", "results_manager"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, transitionBody);
  if ("res" in b) return b.res;
  const { error } = await g.ctx.supabase.rpc("transition_election", { p_election: id, p_to: b.data.to });
  if (error) return dbErrorResponse(error);
  return json({ ok: true, status: b.data.to });
}
