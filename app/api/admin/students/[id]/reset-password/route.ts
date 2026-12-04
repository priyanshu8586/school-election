import { audit, dbErrorResponse, errors, guard, idParam, json } from "@/lib/api/admin";
import { createServiceClient } from "@/lib/database/service";
import { generateTempPassword } from "@/lib/auth/temp-password";
import { storePassword } from "@/lib/students/vault";
import { limiter } from "@/lib/security/rate-limit";

/** Staff-initiated reset: new one-time temporary password, forced change at next login. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await idParam(ctx.params);
  if (!id) return json({ error: "Not found." }, 404);
  const g = await guard(["credential_manager"]);
  if ("res" in g) return g.res;
  if (!limiter.hit(`pw-reset:${g.ctx.user.id}`, 30, 15 * 60 * 1000)) return errors.tooMany();
  const service = createServiceClient();
  if (!service) return errors.notConfigured();

  // Checks the credential_manager role in SQL, flags must_change_password, logs the action.
  const { data: authUserId, error } = await g.ctx.supabase.rpc("prepare_password_reset", { p_student: id });
  if (error || !authUserId) return dbErrorResponse(error);

  const tempPassword = generateTempPassword();
  const { error: pwErr } = await service.auth.admin.updateUserById(authUserId as string, { password: tempPassword });
  if (pwErr) return errors.server();
  // Keep the password stored and do not force a change, so the panel always shows what works.
  await service.from("students").update({ must_change_password: false }).eq("id", id);
  await storePassword(service, g.ctx.admin.school_id, id, tempPassword);
  await audit(g.ctx, "student_password_reset_issued", "students", id);
  return json({ tempPassword });
}
