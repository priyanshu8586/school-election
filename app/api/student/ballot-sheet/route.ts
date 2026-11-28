import { getStudentContext, denial } from "@/lib/auth/session";
import { loadBallotSheet } from "@/lib/voting/ballot-sheet";
import { errors, json } from "@/lib/api/response";
import { isUuid } from "@/lib/security/uuid";

/** Eligible positions, approved candidates and per-position completion. Never returns anyone's choices. */
export async function GET(req: Request) {
  const ctx = await getStudentContext();
  if (!ctx.ok) return denial(ctx);
  if (ctx.student.must_change_password) return json({ error: "Choose a new password before voting.", reason: "password_change_required" }, 403);

  const election = new URL(req.url).searchParams.get("election");
  try {
    return json(await loadBallotSheet(ctx.supabase, election && isUuid(election) ? election : null));
  } catch {
    return errors.server();
  }
}
