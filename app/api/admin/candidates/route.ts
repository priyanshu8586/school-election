import { audit, dbErrorResponse, guard, json, parseBody } from "@/lib/api/admin";
import { candidateCreate } from "@/lib/validation/schemas";
import { CANDIDATE_SELECT } from "@/lib/api/routes/candidates";

export async function GET(req: Request) {
  const g = await guard(["election_admin", "results_manager", "auditor"]);
  if ("res" in g) return g.res;
  const url = new URL(req.url);
  let q = g.ctx.supabase.from("candidates").select(CANDIDATE_SELECT).eq("school_id", g.ctx.admin.school_id).order("created_at", { ascending: false }).limit(500);
  const election = url.searchParams.get("election_id");
  const position = url.searchParams.get("position_id");
  const uuid = /^[0-9a-f-]{36}$/i;
  if (election && uuid.test(election)) q = q.eq("election_id", election);
  if (position && uuid.test(position)) q = q.eq("position_id", position);
  const { data, error } = await q;
  return error ? dbErrorResponse(error) : json({ items: data });
}

export async function POST(req: Request) {
  const g = await guard(["election_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, candidateCreate);
  if ("res" in b) return b.res;
  const { student_code, ...rest } = b.data;
  const sb = g.ctx.supabase;

  // The admin types a Student ID; resolve it inside this school only.
  const { data: student } = await sb.from("students").select("id").eq("school_id", g.ctx.admin.school_id).eq("student_code", student_code).maybeSingle();
  if (!student) return json({ error: `No student with ID "${student_code}" was found.` }, 404);

  const { data, error } = await sb.from("candidates")
    .insert({ ...rest, student_id: student.id, school_id: g.ctx.admin.school_id }).select(CANDIDATE_SELECT).single();
  if (error) return dbErrorResponse(error);
  await audit(g.ctx, "candidate_created", "candidates", (data as unknown as { id: string }).id);
  return json({ item: data }, 201);
}
