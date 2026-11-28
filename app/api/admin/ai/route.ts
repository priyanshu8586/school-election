import { z } from "zod";
import { guard, json, parseBody } from "@/lib/api/admin";
import { errors } from "@/lib/api/response";
import { roleAllowed } from "@/lib/auth/identity";
import { limiter } from "@/lib/security/rate-limit";
import { electionFacts, turnoutFacts } from "@/lib/ai/context";
import { ANNOUNCEMENT_SYSTEM, TURNOUT_SYSTEM, wrap } from "@/lib/ai/prompts";
import { runAssistant } from "@/lib/ai/run";
import { aiConfig } from "@/lib/ai/provider";
import { uuid } from "@/lib/validation/schemas";

const schema = z.discriminatedUnion("feature", [
  z.object({ feature: z.literal("announcement_draft"), topic: z.string().trim().min(3).max(400), electionId: uuid.optional() }),
  z.object({ feature: z.literal("turnout_summary"), electionId: uuid }),
]);

/** Admin drafting help. Output is draft text only: it is shown to the admin and never written anywhere by this route. */
export async function POST(req: Request) {
  const g = await guard([]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, schema);
  if ("res" in b) return b.res;
  if (!limiter.hit(`ai:${g.ctx.user.id}`, 10, 60_000)) return errors.tooMany();
  if (!aiConfig()) return json({ error: "The AI assistant is not set up yet." }, 503);
  const sb = g.ctx.supabase; const d = b.data;

  if (d.feature === "announcement_draft") {
    if (!roleAllowed(g.ctx.admin.roles as never, ["election_admin"])) return errors.forbidden();
    let facts = "No election selected.";
    if (d.electionId) {
      const { data } = await sb.from("elections").select("name,description,status,start_at,end_at,rules_text").eq("id", d.electionId).eq("school_id", g.ctx.admin.school_id).maybeSingle();
      if (!data) return json({ error: "Not found." }, 404);
      facts = electionFacts(data);
    }
    const out = await runAssistant(sb, "announcement_draft", ANNOUNCEMENT_SYSTEM, wrap(facts, d.topic), d.topic, 300);
    return reply(out);
  }

  const { data: el } = await sb.from("elections").select("name,status").eq("id", d.electionId).eq("school_id", g.ctx.admin.school_id).maybeSingle();
  if (!el || el.status === "draft") return json({ error: "Not found." }, 404);
  const { data: rows, error } = await sb.rpc("participation_stats", { p_election: d.electionId });
  if (error) return json({ error: "Could not load turnout." }, 500);
  const all = (rows ?? []) as { dimension: string; label: string; eligible: number; voted: number }[];
  const overall = all.find((r) => r.dimension === "overall");
  const facts = turnoutFacts(el.name, { eligible: Number(overall?.eligible ?? 0), voted: Number(overall?.voted ?? 0) }, all.filter((r) => r.dimension === "class"), all.filter((r) => r.dimension === "position"));
  return reply(await runAssistant(sb, "turnout_summary", TURNOUT_SYSTEM, wrap(facts, "Summarise the turnout."), `turnout_summary:${d.electionId}`, 300));
}

function reply(out: Awaited<ReturnType<typeof runAssistant>>) {
  if (out.kind === "not_configured") return json({ error: "The AI assistant is not set up yet." }, 503);
  if (out.kind === "failed") return json({ error: "The assistant is unavailable right now. Please try again later." }, 502);
  return json({ draft: out.text, refused: out.kind === "refused", note: "AI-written draft. Check the facts before using it." });
}
