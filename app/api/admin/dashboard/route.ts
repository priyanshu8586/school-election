import { dbErrorResponse, guard, json } from "@/lib/api/admin";
import { isUuid } from "@/lib/security/uuid";

type Row = { dimension: string; key_id: string | null; label: string; eligible: number; voted: number };

/** Aggregates only: counts and participation. No ballot rows and no individual choices exist in this response. */
export async function GET(req: Request) {
  const g = await guard([]);
  if ("res" in g) return g.res;
  const sb = g.ctx.supabase;

  const [stats, elections] = await Promise.all([
    sb.rpc("dashboard_stats"),
    sb.from("elections").select("id,name,status,start_at,end_at").eq("school_id", g.ctx.admin.school_id).neq("status", "draft").order("start_at", { ascending: false }).limit(50),
  ]);
  if (stats.error) return dbErrorResponse(stats.error);
  if (elections.error) return dbErrorResponse(elections.error);

  const list = elections.data ?? [];
  const wanted = new URL(req.url).searchParams.get("election");
  const selected = (wanted && isUuid(wanted) ? list.find((e) => e.id === wanted) : null) ?? list.find((e) => e.status === "voting_open") ?? list[0] ?? null;

  let participation: Row[] = [];
  let hourly: { hour_bucket: string; ballots: number }[] = [];
  if (selected) {
    const [p, h] = await Promise.all([sb.rpc("participation_stats", { p_election: selected.id }), sb.rpc("ballots_by_hour", { p_election: selected.id })]);
    if (p.error) return dbErrorResponse(p.error);
    if (h.error) return dbErrorResponse(h.error);
    participation = (p.data ?? []) as Row[];
    hourly = (h.data ?? []) as typeof hourly;
  }
  const num = (v: unknown) => Number(v ?? 0);
  const overall = participation.find((r) => r.dimension === "overall");
  const pick = (d: string) => participation.filter((r) => r.dimension === d).map((r) => ({ label: r.label, eligible: num(r.eligible), voted: num(r.voted) }));

  return json({
    stats: Object.fromEntries(Object.entries((stats.data as Record<string, unknown>[])[0] ?? {}).map(([k, v]) => [k, num(v)])),
    elections: list.map(({ id, name, status }) => ({ id, name, status })),
    selected: selected ? { id: selected.id, name: selected.name, status: selected.status } : null,
    participation: {
      eligible: num(overall?.eligible), voted: num(overall?.voted),
      rate: num(overall?.eligible) ? Math.round((num(overall?.voted) / num(overall?.eligible)) * 1000) / 10 : 0,
      byClass: pick("class"), bySection: pick("section"), byPosition: pick("position"),
    },
    activity: hourly.map((r) => ({ hour: r.hour_bucket, ballots: num(r.ballots) })),
  });
}
