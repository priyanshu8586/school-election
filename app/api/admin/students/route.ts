import { audit, dbErrorResponse, errors, guard, json, parseBody } from "@/lib/api/admin";
import { createServiceClient } from "@/lib/database/service";
import { createStudentAccount } from "@/lib/students/create";
import { loadPasswords } from "@/lib/students/vault";
import { listQuery, studentCreate } from "@/lib/validation/schemas";

const STUDENT_SELECT = "id,student_code,full_name,class_id,section_id,house_id,account_status,is_eligible,must_change_password,created_at,classes(name),sections(name),houses(name)";

export async function GET(req: Request) {
  const g = await guard(["student_manager", "credential_manager", "election_admin"]);
  if ("res" in g) return g.res;
  const p = listQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return errors.badRequest();
  const { page, pageSize } = p.data;
  // Strip everything except plain search characters so the value cannot alter the PostgREST filter.
  const q = (p.data.q ?? "").replace(/[^A-Za-z0-9 ._-]/g, "").trim();

  let query = g.ctx.supabase.from("students").select(STUDENT_SELECT, { count: "exact" })
    .eq("school_id", g.ctx.admin.school_id).order("student_code")
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,student_code.ilike.%${q}%`);
  const { data, error, count } = await query;
  if (error) return dbErrorResponse(error);
  // Only staff who manage students or credentials get to see stored passwords.
  let items: unknown[] = data ?? [];
  const service = createServiceClient();
  if (service && (g.ctx.admin.roles.includes("student_manager") || g.ctx.admin.roles.includes("credential_manager") || g.ctx.admin.roles.includes("super_admin"))) {
    const pw = await loadPasswords(service, (data ?? []).map((r) => r.id));
    items = (data ?? []).map((r) => ({ ...r, password: pw.get(r.id) ?? null }));
  }
  return json({ items, total: count ?? 0, page, pageSize });
}

export async function POST(req: Request) {
  const g = await guard(["student_manager"]);
  if ("res" in g) return g.res;
  const b = await parseBody(req, studentCreate);
  if ("res" in b) return b.res;
  const service = createServiceClient();
  if (!service) return errors.notConfigured();

  const r = await createStudentAccount(g.ctx.supabase, service, g.ctx.admin.school_id, b.data);
  if (!r.ok) return dbErrorResponse(r.error);
  await audit(g.ctx, "student_created", "students", r.created.id);
  // The temporary password is returned once and never stored or logged.
  return json({ id: r.created.id, studentId: r.created.student_code, tempPassword: r.created.tempPassword }, 201);
}
