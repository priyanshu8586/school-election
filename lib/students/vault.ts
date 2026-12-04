import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptPassword, encryptPassword } from "@/lib/security/vault";

/** Best-effort: if storing fails the password is still shown once in the response. */
export async function storePassword(service: SupabaseClient, schoolId: string, studentId: string, password: string): Promise<boolean> {
  try {
    const ciphertext = encryptPassword(password);
    if (!ciphertext) return false;
    const { error } = await service.from("student_password_vault")
      .upsert({ student_id: studentId, school_id: schoolId, ciphertext, updated_at: new Date().toISOString() });
    return !error;
  } catch { return false; }
}

export async function loadPasswords(service: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  try {
    const { data } = await service.from("student_password_vault").select("student_id,ciphertext").in("student_id", ids);
    for (const r of data ?? []) { const p = decryptPassword(r.ciphertext); if (p) out.set(r.student_id, p); }
  } catch { /* shown as "—" */ }
  return out;
}

export async function forgetPassword(service: SupabaseClient, studentId: string) {
  try { await service.from("student_password_vault").delete().eq("student_id", studentId); } catch { /* ignore */ }
}
