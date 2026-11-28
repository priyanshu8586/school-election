import { z } from "zod";
import { getStudentContext, denial } from "@/lib/auth/session";
import { errors, json } from "@/lib/api/response";
import { voteErrorResponse } from "@/lib/api/vote-errors";
import { limiter, clientIp } from "@/lib/security/rate-limit";

// Unknown keys (for example a forged studentId) are stripped: identity only ever comes from the session.
const body = z.object({
  electionId: z.string().uuid(),
  positionId: z.string().uuid(),
  candidateIds: z.array(z.string().uuid()).min(1).max(50),
});

export async function POST(req: Request) {
  const ctx = await getStudentContext();
  if (!ctx.ok) return denial(ctx);
  if (ctx.student.must_change_password) return json({ error: "Choose a new password before voting.", reason: "password_change_required" }, 403);

  if (!limiter.hit(`vote:${ctx.user.id}`, 40, 60_000) || !limiter.hit(`vote-ip:${clientIp(req.headers)}`, 300, 60_000)) return errors.tooMany();

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();
  const { electionId, positionId, candidateIds } = parsed.data;

  // cast_vote() reads the voter from auth.uid() itself and runs the whole check-consume-insert in one transaction.
  const { error } = await ctx.supabase.rpc("cast_vote", { p_election: electionId, p_position: positionId, p_candidate_ids: candidateIds });
  if (error) return voteErrorResponse(error);

  // No receipt, no choice echoed back: nothing links this student to a candidate.
  return json({ status: "recorded" }, 201);
}
