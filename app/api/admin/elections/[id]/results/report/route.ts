import { dbErrorResponse, guard, idParam, json } from "@/lib/api/admin";
import { groupResults, type ResultRow } from "@/lib/results/group";
import { resultsCsv } from "@/lib/results/csv";
import { resultsPdf } from "@/lib/results/pdf";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "election";

/** ?format=csv|pdf. Results managers and auditors only. Aggregate results; no voter information exists in it. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["results_manager", "auditor"]);
  if ("res" in g) return g.res;
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "csv" && format !== "pdf") return json({ error: "format must be csv or pdf." }, 400);

  const [rows, el] = await Promise.all([
    g.ctx.supabase.rpc("results_overview", { p_election: id }),
    g.ctx.supabase.from("elections").select("name,status").eq("id", id).eq("school_id", g.ctx.admin.school_id).maybeSingle(),
  ]);
  if (rows.error) return dbErrorResponse(rows.error);
  if (!el.data) return json({ error: "Not found." }, 404);
  const positions = groupResults((rows.data ?? []) as ResultRow[]);
  if (positions.length === 0) return json({ error: "Calculate the results first." }, 409);

  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const base = `${slug(el.data.name)}-results`;
  if (format === "csv") {
    return new Response(resultsCsv(el.data.name, positions), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"` } });
  }
  const pdf = await resultsPdf(el.data.name, el.data.status, positions);
  return new Response(pdf as unknown as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${base}.pdf"` } });
}
