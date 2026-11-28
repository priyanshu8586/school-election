import { audit, errors, guard, json } from "@/lib/api/admin";
import { createServiceClient } from "@/lib/database/service";
import { createStudentAccount } from "@/lib/students/create";
import { MAX_CSV_BYTES, parseStudentCsv, type Lookups } from "@/lib/csv/students";
import { limiter } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/**
 * Bulk student import. All-or-nothing: if any row is invalid, nothing is created and the
 * per-row errors are returned (422). On success each student gets a one-time temporary
 * password, returned once in the response body only.
 */
export async function POST(req: Request) {
  const g = await guard(["student_manager"]);
  if ("res" in g) return g.res;
  if (!limiter.hit(`csv-import:${g.ctx.user.id}`, 10, 15 * 60 * 1000)) return errors.tooMany();

  if (Number(req.headers.get("content-length") ?? 0) > MAX_CSV_BYTES + 16 * 1024) return json({ error: "The file is larger than 1 MB." }, 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return errors.badRequest();
  if (file.size > MAX_CSV_BYTES) return json({ error: "The file is larger than 1 MB." }, 413);
  const text = await file.text();

  const sb = g.ctx.supabase;
  const sid = g.ctx.admin.school_id;
  const [classes, houses, students] = await Promise.all([
    sb.from("classes").select("id,name,sections(id,name)").eq("school_id", sid),
    sb.from("houses").select("id,name").eq("school_id", sid).eq("is_active", true),
    sb.from("students").select("student_code").eq("school_id", sid).limit(50_000),
  ]);
  if (classes.error || houses.error || students.error) return errors.server();

  const lookups: Lookups = {
    classes: new Map((classes.data ?? []).map((c) => [c.name.toLowerCase(), { id: c.id, sections: new Map((c.sections ?? []).map((s: { id: string; name: string }) => [s.name.toLowerCase(), s.id])) }])),
    houses: new Map((houses.data ?? []).map((h) => [h.name.toLowerCase(), h.id])),
    existingCodes: new Set((students.data ?? []).map((s) => s.student_code.toLowerCase())),
  };

  const { rows, errors: rowErrors } = parseStudentCsv(text, lookups);
  if (rowErrors.length) return json({ error: "The file has errors. Nothing was imported.", errors: rowErrors.slice(0, 200), totalErrors: rowErrors.length }, 422);

  const service = createServiceClient();
  if (!service) return errors.notConfigured();

  const created: { studentId: string; fullName: string; tempPassword: string; id: string }[] = [];
  for (const r of rows) {
    const res = await createStudentAccount(sb, service, sid, r);
    if (!res.ok) {
      // Roll back everything created in this import so the admin can fix the file and retry.
      for (const c of created) {
        const { data: row } = await sb.from("students").select("auth_user_id").eq("id", c.id).maybeSingle();
        await sb.from("students").delete().eq("id", c.id);
        if (row?.auth_user_id) await service.auth.admin.deleteUser(row.auth_user_id);
      }
      return json({ error: `Row ${r.line} could not be imported, so nothing was imported. Check that the Student ID is new and try again.` }, 409);
    }
    created.push({ id: res.created.id, studentId: r.student_code, fullName: r.full_name, tempPassword: res.created.tempPassword });
  }

  await audit(g.ctx, "students_imported", "students", null, { count: created.length });
  return json({ imported: created.length, credentials: created.map(({ studentId, fullName, tempPassword }) => ({ studentId, fullName, tempPassword })) }, 201);
}
