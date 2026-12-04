import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { studentCodeToEmail } from "@/lib/auth/identity";
import { generateTempPassword } from "@/lib/auth/temp-password";
import { storePassword } from "./vault";

export type NewStudent = {
  student_code: string; full_name: string; class_id: string;
  section_id: string | null; house_id: string | null; is_eligible?: boolean;
};
export type Created = { id: string; student_code: string; tempPassword: string };

/**
 * Creates a Supabase Auth user (account class `student`, server-controlled) and the
 * roster row. `db` is the admin's own client, so RLS still requires the student_manager
 * role for the insert; `service` is used only for the auth user. If the roster insert
 * fails, the auth user is removed so no orphan login is left behind.
 */
export async function createStudentAccount(
  db: SupabaseClient, service: SupabaseClient, schoolId: string, s: NewStudent,
): Promise<{ ok: true; created: Created } | { ok: false; error: { code?: string; message?: string } }> {
  const email = studentCodeToEmail(s.student_code, process.env.STUDENT_IDENTITY_DOMAIN ?? "");
  if (!email) return { ok: false, error: { code: "22023", message: "bad student id or identity domain" } };

  const tempPassword = generateTempPassword();
  const { data: user, error: userErr } = await service.auth.admin.createUser({
    email, password: tempPassword, email_confirm: true, app_metadata: { kind: "student" },
  });
  if (userErr || !user.user) return { ok: false, error: { code: "23505", message: "students_school_id_student_code_key" } };

  const { data: row, error } = await db.from("students").insert({
    school_id: schoolId, auth_user_id: user.user.id, student_code: s.student_code, full_name: s.full_name,
    class_id: s.class_id, section_id: s.section_id, house_id: s.house_id,
    is_eligible: s.is_eligible ?? true, account_status: "active", must_change_password: false,
  }).select("id").single();

  if (error || !row) {
    await service.auth.admin.deleteUser(user.user.id);
    return { ok: false, error: error ?? { message: "insert failed" } };
  }
  await storePassword(service, schoolId, row.id, tempPassword);
  return { ok: true, created: { id: row.id, student_code: s.student_code, tempPassword } };
}
