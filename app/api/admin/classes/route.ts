import { audit, dbErrorResponse, guard, json, parseBody } from "@/lib/api/admin";
import { classCreate, sectionCreate } from "@/lib/validation/schemas";
import { z } from "zod";

export async function GET() {
  const g = await guard([]);
  if ("res" in g) return g.res;
  const { data, error } = await g.ctx.supabase.from("classes").select("id,name,sort_order,sections(id,name)").order("sort_order").order("name");
  return error ? dbErrorResponse(error) : json({ items: data });
}

const body = z.union([
  classCreate.extend({ kind: z.literal("class") }),
  sectionCreate.extend({ kind: z.literal("section") }),
]);

export async function POST(req: Request) {
  const g = await guard(["student_manager", "election_admin"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, body);
  if ("res" in b) return b.res;
  const sid = g.ctx.admin.school_id;
  const r = b.data.kind === "class"
    ? await g.ctx.supabase.from("classes").insert({ school_id: sid, name: b.data.name }).select("id,name").single()
    : await g.ctx.supabase.from("sections").insert({ school_id: sid, class_id: b.data.class_id, name: b.data.name }).select("id,name").single();
  if (r.error) return dbErrorResponse(r.error);
  await audit(g.ctx, `${b.data.kind}_created`, b.data.kind === "class" ? "classes" : "sections", r.data.id);
  return json({ item: r.data }, 201);
}
