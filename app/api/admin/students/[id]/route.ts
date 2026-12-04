import { audit, dbErrorResponse, guard, idParam, json, parseBody } from "@/lib/api/admin";
import { createServiceClient } from "@/lib/database/service";
import { studentPatch } from "@/lib/validation/schemas";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["student_manager"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, studentPatch);
  if ("res" in b) return b.res;
  if (Object.keys(b.data).length === 0) return json({ error: "Nothing to change." }, 400);

  const { data, error } = await g.ctx.supabase.from("students").update(b.data)
    .eq("id", id).eq("school_id", g.ctx.admin.school_id)
    .select("id,student_code,full_name,class_id,section_id,house_id,account_status,is_eligible").maybeSingle();
  if (error) return dbErrorResponse(error);
  if (!data) return json({ error: "Not found." }, 404);
  await audit(g.ctx, "student_updated", "students", id, { fields: Object.keys(b.data) });
  return json({ item: data });
}

/** Removes a student and their login. Blocked (409) once the student has voting or candidate records. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["student_manager"]);
  if ("res" in g) return g.res;
  const service = createServiceClient();
  if (!service) return json({ error: "The server is not fully set up." }, 503);

  const { data, error } = await g.ctx.supabase.from("students").delete()
    .eq("id", id).eq("school_id", g.ctx.admin.school_id).select("id,auth_user_id").maybeSingle();
  if (error) {
    if (error.code === "23503") return json({ error: "This student has voting or candidate records, so they cannot be deleted. Suspend the account instead." }, 409);
    return dbErrorResponse(error);
  }
  if (!data) return json({ error: "Not found." }, 404);
  if (data.auth_user_id) await service.auth.admin.deleteUser(data.auth_user_id);
  await audit(g.ctx, "student_deleted", "students", id);
  return json({ ok: true });
}
