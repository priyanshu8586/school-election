import { z } from "zod";
import { getStudentContext, denial } from "@/lib/auth/session";
import { errors, json } from "@/lib/api/response";
import { limiter, clientIp } from "@/lib/security/rate-limit";
import { isCandidatePreferenceQuestion, REFUSAL } from "@/lib/ai/guard";
import { electionFacts } from "@/lib/ai/context";
import { STUDENT_SYSTEM, wrap } from "@/lib/ai/prompts";
import { logRefusal, runAssistant } from "@/lib/ai/run";
import { aiConfig } from "@/lib/ai/provider";

const body = z.object({ message: z.string().trim().min(2).max(500) });

/** Student help: process and schedule questions only. Context is an allow-list of election facts; no student data, no candidate text. */
export async function POST(req: Request) {
  const ctx = await getStudentContext();
  if (!ctx.ok) return denial(ctx);
  if (!limiter.hit(`ai:${ctx.user.id}`, 8, 60_000) || !limiter.hit(`ai-day:${ctx.user.id}`, 60, 86_400_000) || !limiter.hit(`ai-ip:${clientIp(req.headers)}`, 120, 60_000)) return errors.tooMany();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();
  const { message } = parsed.data;

  if (isCandidatePreferenceQuestion(message)) {
    await logRefusal(ctx.supabase, "student_help", message);
    return json({ answer: REFUSAL, refused: true });
  }
  if (!aiConfig()) return json({ error: "The help assistant is not set up yet." }, 503);

  const { data } = await ctx.supabase.from("elections")
    .select("name,description,status,start_at,end_at,rules_text,election_position_links(election_positions(name,description,winner_count,max_votes_per_voter))")
    .neq("status", "draft").in("status", ["upcoming", "registration_open", "voting_open", "voting_closed", "results_published"])
    .order("start_at", { ascending: false }).limit(1).maybeSingle();
  // PostgREST returns an embedded to-one row as an object; normalise defensively to a list of plain rows.
  const links = ((data as unknown as { election_position_links?: { election_positions: unknown }[] } | null)?.election_position_links ?? []);
  const positions = links.flatMap((l) => (Array.isArray(l.election_positions) ? l.election_positions : l.election_positions ? [l.election_positions] : [])) as Record<string, unknown>[];
  const facts = data ? electionFacts(data, positions) : "There is no election scheduled right now.";
  const out = await runAssistant(ctx.supabase, "student_help", STUDENT_SYSTEM, wrap(facts, message), message, 250);
  if (out.kind === "not_configured") return json({ error: "The help assistant is not set up yet." }, 503);
  if (out.kind === "failed") return json({ error: "The assistant is unavailable right now. Please try again later." }, 502);
  return json({ answer: out.text, refused: out.kind === "refused" });
}
