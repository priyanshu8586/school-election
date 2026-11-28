import { z } from "zod";
import { audit, dbErrorResponse, guard, json, parseBody } from "@/lib/api/admin";

export async function GET() {
  const g = await guard([]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("schools").select("id,name,slug").eq("id", g.ctx.admin.school_id).maybeSingle();
  if (error) return dbErrorResponse(error);
  return data ? json({ item: data }) : json({ error: "Not found." }, 404);
}

const patch = z.object({ name: z.string().trim().min(2).max(200) });

/** Only a super admin may rename the school (the database policy says the same). */
export async function PATCH(req: Request) {
  const g = await guard(["super_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, patch);
  if ("res" in b) return b.res;
  const { data, error } = await g.ctx.supabase.from("schools").update({ name: b.data.name }).eq("id", g.ctx.admin.school_id).select("id").maybeSingle();
  if (error) return dbErrorResponse(error);
  if (!data) return json({ error: "Not found." }, 404);
  await audit(g.ctx, "school_renamed", "schools", g.ctx.admin.school_id);
  return json({ ok: true });
}
