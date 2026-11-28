import { dbErrorResponse, guard, json } from "@/lib/api/admin";

const SOURCES = { election: "election_audit_logs", activity: "admin_activity_logs" } as const;

/** Read-only audit feed for auditors (RLS enforces the role in the database too). Newest first, 50 per page. */
export async function GET(req: Request) {
  const g = await guard(["auditor"]);
  if ("res" in g) return g.res;
  const url = new URL(req.url);
  const source = url.searchParams.get("source") ?? "election";
  if (!(source in SOURCES)) return json({ error: "source must be election or activity." }, 400);
  const before = url.searchParams.get("before");
  if (before && Number.isNaN(Date.parse(before))) return json({ error: "Invalid cursor." }, 400);

  let q = g.ctx.supabase.from(SOURCES[source as keyof typeof SOURCES]).select("*").eq("school_id", g.ctx.admin.school_id)
    .order("created_at", { ascending: false }).limit(51);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  if (error) return dbErrorResponse(error);
  const rows = data ?? [];
  return json({ items: rows.slice(0, 50), next: rows.length > 50 ? rows[49].created_at : null });
}
